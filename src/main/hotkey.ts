import { execFile } from 'node:child_process'
import { readdir, readFile, readlink } from 'node:fs/promises'
import { readKeys } from './evdev'
import { heldDecoder } from './media/padInput'
import { isOwnHelper } from './helpers'

// Hold Select + Start to always get back to steamtv: it closes whatever is in front
// (a game, a streaming app, an emulator), or just brings steamtv forward over
// Steam's own UI. Read straight from the controllers' evdev
// devices, so it works while another app has focus.

const HOLD_MS = 1000
const RESCAN_MS = 5000
const KILL_GRACE_MS = 5000
/** Ryujinx ignores SIGTERM (it asks "are you sure?"), so emulators get a shorter wait. */
const EMULATOR_GRACE_MS = 1500

/** Steam's programs that start and watch an app (around pistonTV too): never what pistonTV launched. */
const STEAM_PLUMBING = /(^|\/)(steam-runtime-launch-client|steam-runtime-supervisor|steam-launch-wrapper|reaper|srt-bwrap|pv-adverb)$/

/** Steam's own UI in gamescope's app list. */
const STEAM_UI_APPID = 769
/**
 * pistonTV's own Steam shortcut's 32-bit app id, from what Steam passes when it launches
 * it (SteamAppId, or the 64-bit SteamGameId). Null when not started from Steam.
 */
export const STEAMTV_APPID: number | null = process.env.SteamAppId && process.env.SteamAppId !== '0'
  ? Number(process.env.SteamAppId)
  : process.env.SteamGameId
    ? Number(BigInt(process.env.SteamGameId) >> 32n)
    : null

type Log = (line: string) => void

interface Watched {
  /** Buttons down, by standard-mapping number (triggers included). */
  held: ReadonlySet<number>
}

/** Controllers (devices with a joystick handler) by event node, from the kernel's list. */
async function controllerDevices(): Promise<string[]> {
  const text = await readFile('/proc/bus/input/devices', 'utf8').catch(() => '')
  return text
    .split('\n\n')
    .map((block) => /^H: Handlers=(.*)$/m.exec(block)?.[1] ?? '')
    .filter((handlers) => /\bjs\d+\b/.test(handlers))
    .map((handlers) => /\b(event\d+)\b/.exec(handlers)?.[1])
    .filter((name): name is string => !!name)
    .map((name) => `/dev/input/${name}`)
}

let logXprop: Log = () => {}

/**
 * Runs xprop on gamescope's display; resolves with its output ('' on failure).
 * Always :0, where Steam runs and gamescope keeps its state; apps (steamtv
 * included) may be given a different display.
 */
function xprop(args: string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile('xprop', args, { env: { ...process.env, DISPLAY: ':0' } }, (err, out, stderr) => {
      if (err) logXprop(`hotkey: xprop ${args.join(' ')} failed: ${stderr.trim() || err.message}`)
      resolve(err ? '' : out)
    })
  })
}

/** The Steam app id gamescope is drawing, or null outside Gaming Mode. */
async function appOnScreen(): Promise<number | null> {
  const match = /=\s*(\d+)/.exec(await xprop(['-root', 'GAMESCOPE_FOCUSED_APP_GFX']))
  return match ? Number(match[1]) : null
}

/**
 * Whether gamescope's focused window is one of pistonTV's own. GAMESCOPE_FOCUSABLE_WINDOWS
 * lists window, app id, pid for each: an app pistonTV opens runs in its Steam session, so
 * the app id can't tell them apart, but the pid can.
 */
async function ownWindowInFront(): Promise<boolean> {
  return (await frontState()) === true
}

/** Whether pistonTV's own window is the one gamescope shows; null outside gamescope (a desktop, a dev PC), where only the window's focus says. */
async function frontState(): Promise<boolean | null> {
  const out = await xprop(['-root', 'GAMESCOPE_FOCUSED_WINDOW', 'GAMESCOPE_FOCUSABLE_WINDOWS'])
  const match = /GAMESCOPE_FOCUSED_WINDOW\(CARDINAL\) = (\d+)/.exec(out)
  if (!match) return null
  const focused = Number(match[1])
  const windows = (/GAMESCOPE_FOCUSABLE_WINDOWS\(CARDINAL\) = ([\d, ]+)/.exec(out)?.[1] ?? '').split(',').map(Number)
  for (let i = 0; i + 2 < windows.length; i += 3) if (windows[i] === focused) return windows[i + 2] === process.pid
  return false
}

/** pid → parent pid for every process. */
async function processTree(): Promise<Map<number, number>> {
  const parents = new Map<number, number>()
  for (const entry of await readdir('/proc').catch(() => [] as string[])) {
    if (!/^\d+$/.test(entry)) continue
    const stat = await readFile(`/proc/${entry}/stat`, 'utf8').catch(() => '')
    // Fields after the parenthesised command name: state, ppid, ...
    const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1])
    if (ppid) parents.set(Number(entry), ppid)
  }
  return parents
}

function descendants(root: number, parents: Map<number, number>): number[] {
  const found: number[] = []
  const queue = [root]
  while (queue.length) {
    const pid = queue.shift()!
    for (const [child, parent] of parents) {
      if (parent === pid) {
        found.push(child)
        queue.push(child)
      }
    }
  }
  return found
}

function signal(pids: number[], sig: NodeJS.Signals): void {
  for (const pid of pids) {
    try {
      process.kill(pid, sig)
    } catch {
      // Already gone.
    }
  }
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Asks processes to quit, forces any still running after a grace period, and
 * resolves once they're all gone (or a little after the forced kill).
 */
async function terminate(pids: number[], log: Log, grace = KILL_GRACE_MS): Promise<void> {
  if (!pids.length) return
  signal(pids, 'SIGTERM')
  const deadline = Date.now() + grace
  while (Date.now() < deadline && pids.some(alive)) await sleep(200)
  const stuck = pids.filter(alive)
  if (!stuck.length) return
  log(`hotkey: ${stuck.length} processes ignored SIGTERM; killing`)
  signal(stuck, 'SIGKILL')
  for (let i = 0; i < 10 && pids.some(alive); i++) await sleep(200)
}

/**
 * Processes belonging to Steam app `appid`: everything under its `reaper SteamLaunch
 * AppId=<appid>`, plus any process carrying `SteamAppId=<appid>` in its environment
 * (and their children). The second catches apps that outlived their launch, e.g.
 * Chrome kiosk shortcuts handing a page to a Chrome already running.
 */
async function steamLaunchProcesses(appid: number): Promise<number[]> {
  const parents = await processTree()
  const found = new Set<number>()
  const tag = `SteamAppId=${appid}`
  for (const pid of parents.keys()) {
    if (pid === process.pid) continue
    const args = (await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '')).split('\0')
    const reaper = args.includes('SteamLaunch') && args.includes(`AppId=${appid}`)
    const tagged = !reaper && (await readFile(`/proc/${pid}/environ`, 'utf8').catch(() => '')).split('\0').includes(tag)
    if (!reaper && !tagged) continue
    if (tagged) found.add(pid)
    for (const child of descendants(pid, parents)) found.add(child)
  }
  found.delete(process.pid)
  return [...found]
}

/**
 * What steamtv launched itself (emulators): everything in steamtv's Steam session
 * except steamtv's own processes. Works even if steamtv restarted since.
 */
async function launchedBySteamtv(): Promise<number[]> {
  const parents = await processTree()
  // steamtv itself: this process, Electron's helpers (same executable) and the
  // chain above it. Emulators are children of this process too, so the
  // executable is what tells them apart.
  const ours = new Set([process.pid])
  for (const pid of descendants(process.pid, parents)) {
    if ((await readlink(`/proc/${pid}/exe`).catch(() => '')) === process.execPath) ours.add(pid)
  }
  for (let pid = parents.get(process.pid); pid; pid = parents.get(pid)) ours.add(pid)
  // Under Steam, everything in pistonTV's Steam session; without it (development), its children.
  const session = STEAMTV_APPID === null ? descendants(process.pid, parents) : await steamLaunchProcesses(STEAMTV_APPID)
  // pistonTV's own helpers (virtual keyboard and controller) aren't something it launched.
  for (const pid of session) if (isOwnHelper(pid)) for (const p of [pid, ...descendants(pid, parents)]) ours.add(p)
  // Nor is Steam's own machinery for running pistonTV: its launch client carries pistonTV's app
  // id but isn't under it, and closing it makes Steam close pistonTV (the game in front stayed).
  for (const pid of session) {
    const program = (await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '')).split('\0')[0]
    if (STEAM_PLUMBING.test(program)) ours.add(pid)
  }
  const candidates = session.filter((pid) => !ours.has(pid))
  // The AppImage runtime sits beside steamtv in the session and keeps its files
  // mounted; closing it pulls steamtv's own files away and crashes it.
  const runtime = new Set<number>()
  for (const pid of candidates) {
    const program = (await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '')).split('\0')[0]
    if (/\/(steamtv|vaportv)[^/]*\.AppImage$/i.test(program)) {
      runtime.add(pid)
      for (const child of descendants(pid, parents)) runtime.add(child)
    }
  }
  return candidates.filter((pid) => !runtime.has(pid))
}

export interface HotkeyOptions {
  /** Brings the steamtv window to the front. */
  bringBack: () => void
  /** Name of what steamtv launched for a Steam app id, or of its running emulator game. */
  nameFor: (target: number | 'emulator') => string | undefined
  /** Whether that is a game (rather than an app such as Kodi or Netflix). */
  isGame: (target: number | 'emulator') => boolean
  /** An app is being closed (show the closing animation)... */
  onClosing: (name: string | undefined) => void
  /** ...and now it's gone. */
  onClosed: () => void
  /** The combo held with pistonTV itself in front (nothing else to close): it closes its own video, if one's playing. */
  onOwnInFront?: () => void
  /** The close combo's two buttons (standard-mapping numbers; Settings → Controller), Select + Start unless changed. */
  closeCombo?: () => [number, number]
  log: Log
}

/** Closing animation: shown at least this long so it doesn't just flicker. */
const MIN_CLOSING_MS = 900

/** Shows the closing animation over steamtv while `pids` shut down behind it. */
async function closeWithAnimation(options: HotkeyOptions, pids: number[], name: string | undefined, grace?: number): Promise<void> {
  const shown = Date.now()
  // steamtv first, so the animation is what's on screen while the app closes.
  options.onClosing(name)
  options.bringBack()
  await terminate(pids, options.log, grace)
  await sleep(Math.max(0, MIN_CLOSING_MS - (Date.now() - shown)))
  options.onClosed()
  // Steam sometimes puts its own UI up as the app goes; make sure steamtv stays.
  setTimeout(options.bringBack, 500)
}

/** pid and command of each, for the log (what's about to be closed). */
async function describe(pids: number[]): Promise<string> {
  const lines = await Promise.all(
    pids.slice(0, 8).map(async (pid) => `${pid} ${(await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '?')).replace(/\0/g, ' ').trim().slice(0, 120)}`)
  )
  return lines.join(' | ') + (pids.length > 8 ? ` | …${pids.length - 8} more` : '')
}

async function closeForeground(options: HotkeyOptions): Promise<void> {
  const { log } = options
  const emulator = await launchedBySteamtv()
  if (emulator.length) {
    // Emulators run inside steamtv's own Steam session, so close just them.
    log(`hotkey: closing what steamtv launched (${emulator.length} processes): ${await describe(emulator)}`)
    await closeWithAnimation(options, emulator, options.nameFor('emulator'), EMULATOR_GRACE_MS)
  } else {
    const appid = await appOnScreen()
    // pistonTV itself in front: it may have something of its own to close (a video playing).
    if (appid === STEAMTV_APPID) return options.onOwnInFront?.()
    if (appid === null || appid === STEAM_UI_APPID) {
      // Nothing to close; Steam's own UI is over steamtv.
      log(`hotkey: bringing steamtv forward (on screen: ${appid})`)
      options.bringBack()
      return
    }
    const pids = await steamLaunchProcesses(appid)
    log(`hotkey: closing app ${appid} (${pids.length} processes)`)
    await closeWithAnimation(options, pids, options.nameFor(appid))
  }
}

/** What's in front: a game, an app, or nothing to close (pistonTV or Steam's own UI). */
async function inFront(options: HotkeyOptions): Promise<'game' | 'app' | null> {
  if ((await launchedBySteamtv()).length) return options.isGame('emulator') ? 'game' : 'app'
  const appid = await appOnScreen()
  if (appid === null || appid === STEAMTV_APPID || appid === STEAM_UI_APPID) return null
  return options.isGame(appid) ? 'game' : 'app'
}

/** Closing what's in front from elsewhere (a remote's Home), and telling a game from an app first. */
export interface Foreground {
  close: () => void
  kind: () => Promise<'game' | 'app' | null>
  /** An app pistonTV opened itself (Kodi, Plex) left running behind it: close it. Games are left alone. */
  closeAppBehind: () => Promise<void>
  /** Whether what's in front (a Steam app, or one pistonTV opened itself) runs a program matching `pattern`. */
  runs: (pattern: RegExp) => Promise<boolean>
  /** Whether pistonTV's own window is in front, rather than an app it opened. */
  ownInFront: () => Promise<boolean>
  /** The same, or null where there's no gamescope to ask. */
  frontState: () => Promise<boolean | null>
}

async function frontRuns(pattern: RegExp): Promise<boolean> {
  const appid = await appOnScreen()
  if (appid === null || appid === STEAM_UI_APPID) return false
  const pids = appid === STEAMTV_APPID ? await launchedBySteamtv() : await steamLaunchProcesses(appid)
  for (const pid of pids) {
    const command = (await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '')).replace(/\0/g, ' ')
    if (pattern.test(command)) return true
  }
  return false
}

/** Watches controllers for Select + Start; returns the same closing for other triggers. */
export function startHotkey(options: HotkeyOptions): Foreground {
  const foreground: Foreground = {
    close: () => {
      closeForeground(options).catch((err) => options.log(`hotkey: ${err}`))
    },
    kind: () => inFront(options),
    closeAppBehind: async () => {
      if (options.isGame('emulator')) return
      const pids = await launchedBySteamtv()
      if (!pids.length) return
      options.log(`hotkey: ${options.nameFor('emulator') ?? 'an app'} was left running behind pistonTV; closing it (${pids.length} processes)`)
      await terminate(pids, options.log)
    },
    runs: frontRuns,
    ownInFront: ownWindowInFront,
    frontState
  }
  if (process.platform !== 'linux') return foreground
  logXprop = options.log
  const watched = new Map<string, Watched>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const anyComboHeld = (): boolean => {
    const [a, b] = options.closeCombo?.() ?? [8, 9]
    return [...watched.values()].some((w) => w.held.has(a) && w.held.has(b))
  }

  const update = (): void => {
    if (anyComboHeld()) {
      timer ??= setTimeout(() => {
        timer = undefined
        if (anyComboHeld()) closeForeground(options).catch((err) => options.log(`hotkey: ${err}`))
      }, HOLD_MS)
    } else {
      clearTimeout(timer)
      timer = undefined
    }
  }

  const watch = (path: string): void => {
    const device: Watched = { held: new Set() }
    // Any two buttons can be the combo (Settings → Controller), the triggers too, so every button's tracked.
    const decoder = heldDecoder((held) => {
      device.held = held
      update()
    })
    readKeys(
      path,
      decoder.key,
      () => {
        watched.delete(path)
        update()
      },
      decoder.abs
    )
    watched.set(path, device)
    options.log(`hotkey: watching ${path}`)
  }

  // Same as holding the combo; lets the close path be tested from a shell
  // (`kill -USR2 <steamtv pid>`) without pressing buttons.
  process.on('SIGUSR2', () => {
    options.log('hotkey: triggered by SIGUSR2')
    closeForeground(options).catch((err) => options.log(`hotkey: ${err}`))
  })

  const rescan = async (): Promise<void> => {
    for (const path of await controllerDevices()) if (!watched.has(path)) watch(path)
  }
  rescan()
  setInterval(rescan, RESCAN_MS)
  return foreground
}

/** Puts steamtv back in front if Steam's UI is over it (e.g. after an app closed). */
export async function ensureSteamtvInFront(log: Log): Promise<void> {
  if ((await appOnScreen()) === STEAMTV_APPID) return
  log('hotkey: putting steamtv first in gamescope\'s app order')
  // Steam picks the app in front through this list. Cleared first: setting the
  // value it already has isn't seen as a change.
  await xprop(['-root', '-remove', 'GAMESCOPECTRL_BASELAYER_APPID'])
  await xprop(['-root', '-f', 'GAMESCOPECTRL_BASELAYER_APPID', '32c', '-set', 'GAMESCOPECTRL_BASELAYER_APPID', `${STEAMTV_APPID},${STEAM_UI_APPID}`])
}
