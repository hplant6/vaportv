import { execFile, spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { copyFile, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { flatpakInstalled } from '../library/emulators'
import { installFlatpak } from '../appSetup'
import { STEAMTV_APPID } from '../hotkey'
import { buttonName, DEFAULT_COMBOS, type Combos, type Controls } from '../../shared/controls'
import { buttonIcon } from '../../shared/buttonIcons'
import { controllerFamily, type ControllerFamily } from '../../shared/controllers'
import { readFile } from 'node:fs/promises'
import { MpvIpc, type MpvEvent } from './mpvIpc'
import { padId, readPads, type PadDirection } from './padInput'
import { handle, initialState, tick, type PlayerCommand, type PlayerInput, type PlayerShortcut, type PlayerState, type PlayerTrack } from './playerUi'
import { OSD_H, OSD_W, renderOsd, type OsdFonts } from './playerOsd'
import { SUBTITLE_FONTS, subtitleProperties, subtitleStyleOf } from './subtitleStyle'
import { app } from 'electron'
import { loadConfig, saveConfig } from '../config'

// Movies and shows play in mpv (a Flatpak, installed from Flathub the first time): it plays the
// server's file as it is (H.265, any audio, picture subtitles) with the GPU decoding, so the
// server never converts anything. pistonTV runs it over its JSON IPC socket and draws the controls
// on mpv's own screen (playerUi.ts, playerOsd.ts), so it looks and works like pistonTV's player.
//
// Input: mpv has the window, so a remote's or keyboard's keys reach mpv, whose input.conf (written
// here, with every built-in binding off) hands them back to pistonTV as script messages. mpv doesn't
// read controllers any more, and pistonTV's page has lost focus, so controllers are read here
// (padInput.ts).
//
// Gamescope shows a window only if it knows which Steam app it belongs to. mpv runs in Flatpak's
// sandbox, whose process ids gamescope can't trace back to pistonTV's Steam session, so its window
// is tagged with pistonTV's app id (STEAM_GAME), as soon as mpv says which window it is.

export const MPV = 'io.mpv.Mpv'
/** mpv's own config folder for pistonTV, inside its Flatpak's data (so the sandbox can read it), apart from the user's own mpv settings. */
const CONFIG_DIR = join(homedir(), '.var', 'app', MPV, 'config', 'vaportv')
const FONTS_DIR = join(CONFIG_DIR, 'fonts')
/** Flatpak shares this folder with the sandbox at the same path: where the IPC socket goes. */
const RUNTIME_DIR = join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid?.() ?? 1000}`, 'app', MPV)
const REPORT_MS = 10_000
const CONNECT_TIMEOUT_MS = 20_000
/** mpv gone this soon without playing anything: it didn't work, so the page's player takes over. */
const FAILED_WITHIN_MS = 15_000

/** Keys (a remote's, a keyboard's) → what they do. Everything else does nothing. */
const KEYS: [string, PlayerInput][] = [
  ['UP', 'up'],
  ['DOWN', 'down'],
  ['LEFT', 'left'],
  ['RIGHT', 'right'],
  ['ENTER', 'select'],
  ['KP_ENTER', 'select'],
  ['ESC', 'back'],
  ['BS', 'back'],
  ['SPACE', 'playPause'],
  ['PLAYPAUSE', 'playPause'],
  ['PLAY', 'playPause'],
  ['PAUSE', 'playPause'],
  ['STOP', 'stop'],
  ['FORWARD', 'skipOn'],
  ['REWIND', 'skipBack'],
  ['NEXT', 'skipOn'],
  ['PREV', 'skipBack'],
  ['y', 'tracks'],
  ['t', 'tracks']
]
/** Held, these repeat (a remote's arrows: through a menu, along the seek bar). mpv repeats only commands marked so. */
const REPEATING = new Set<PlayerInput>(['up', 'down', 'left', 'right'])
const INPUT_CONF = `# Written by pistonTV each time it plays something: keys go back to pistonTV, which draws the controls.
${KEYS.map(([key, input]) => `${key} ${REPEATING.has(input) ? 'repeatable ' : ''}script-message vtv ${input}`).join('\n')}
`

export interface ExternalPlay {
  title: string
  subtitle: string
  url: string
  startSeconds: number
  durationSeconds?: number
  /** The server's tracks, in the file's order (and subtitle files beside it). */
  audioStreams: { index: number; name: string }[]
  subtitleStreams: { index: number; name: string; url?: string }[]
  /** The ones the server would pick (Emby's stream index; subtitle -1: none; unset: mpv's own choice). */
  audio?: number
  subtitleTrack?: number
  /** A file of your own (local videos): its folder, which mpv's sandbox is let read. */
  readable?: string
}

export interface PlayerHooks {
  /** Where it's got to (seconds), as it plays, on pausing, and as it stops. */
  onPosition: (event: 'start' | 'progress' | 'stop', seconds: number, paused: boolean) => void
  controls: Controls
  /** The two-button presses: the close one stops the film, as over a game. */
  combos?: Combos
  log: (line: string) => void
  report?: (line: string) => void
  /** Audio or subtitles picked in the menu: what's playing now (the server's stream indexes; subtitle -1 off; unset where it can't be told). */
  onTracks?: (audio: number | undefined, subtitle: number | undefined) => void
  /** How long it is (seconds), once mpv knows: local videos keep it, for how far in they are. */
  onDuration?: (seconds: number) => void
}

/** Where the subtitles' fonts are: the app's resources, or build/ in development. */
const SUBTITLE_FONT_DIR = (): string => (app.isPackaged ? join(process.resourcesPath, 'subtitle-fonts') : join(app.getAppPath(), 'build', 'subtitle-fonts'))

/** pistonTV's fonts, copied where mpv's sandbox can read them; the families' names for the drawing. */
async function installFonts(log: (line: string) => void): Promise<OsdFonts> {
  const renderer = join(__dirname, '..', 'renderer')
  const assets = join(renderer, 'assets')
  const files = await readdir(assets).catch(() => [] as string[])
  const find = (pattern: RegExp): string | undefined => {
    const name = files.find((f) => pattern.test(f))
    return name ? join(assets, name) : undefined
  }
  const wanted: [string | undefined, string][] = [
    [find(/^bricolage-grotesque-latin-400-normal.*\.woff2$/), 'body-400.woff2'],
    [find(/^bricolage-grotesque-latin-800-normal.*\.woff2$/), 'body-800.woff2'],
    [find(/^TiltWarp.*\.ttf$/), 'tilt-warp.ttf'],
    [join(renderer, 'private', 'display.woff2'), 'display.woff2'],
    // The subtitles' fonts (subtitleStyle.ts), packaged beside the app.
    ...SUBTITLE_FONTS.filter((f) => f.file).map((f): [string, string] => [join(SUBTITLE_FONT_DIR(), f.file!), f.file!])
  ]
  await mkdir(FONTS_DIR, { recursive: true })
  for (const [from, to] of wanted) {
    if (!from || !existsSync(from)) continue
    const dest = join(FONTS_DIR, to)
    try {
      if (!existsSync(dest) || statSync(dest).size !== statSync(from).size) await copyFile(from, dest)
    } catch (err) {
      log(`player: couldn't copy the font ${to}: ${err}`)
    }
  }
  return {
    display: existsSync(join(FONTS_DIR, 'display.woff2')) ? 'Marvin Visions Big Bold' : 'Tilt Warp',
    body: 'Bricolage Grotesque 96pt ExtraBold',
    bodyBold: 'Bricolage Grotesque 96pt ExtraBold ExtraBold'
  }
}

function xprop(display: string | undefined, args: string[]): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile('xprop', args, { env: { ...process.env, ...(display ? { DISPLAY: display } : {}) } }, (err, _out, stderr) =>
      err ? reject(new Error(stderr.trim() || err.message)) : resolve()
    )
  )
}

/** mpv's track list entry (the parts used). */
interface MpvTrack {
  id: number
  type: 'video' | 'audio' | 'sub'
  title?: string
  lang?: string
  codec?: string
  external?: boolean
  'external-filename'?: string
  'demux-channel-count'?: number
}

const LANGUAGES: Record<string, string> = { eng: 'English', en: 'English', fre: 'French', fra: 'French', ger: 'German', deu: 'German', spa: 'Spanish', ita: 'Italian', jpn: 'Japanese', ja: 'Japanese', kor: 'Korean', chi: 'Chinese', zho: 'Chinese', por: 'Portuguese', rus: 'Russian', dut: 'Dutch', nld: 'Dutch', swe: 'Swedish', nor: 'Norwegian', dan: 'Danish', fin: 'Finnish', pol: 'Polish', ara: 'Arabic', hin: 'Hindi' }

/** mpv's own name for a track, when the server's can't be matched to it. */
function mpvName(track: MpvTrack, n: number): string {
  const language = track.lang ? LANGUAGES[track.lang] ?? track.lang.toUpperCase() : ''
  const channels = track['demux-channel-count'] ? ({ 1: 'Mono', 2: 'Stereo', 6: '5.1', 8: '7.1' } as Record<number, string>)[track['demux-channel-count']] : ''
  const parts = [track.title, language, channels, track.codec?.toUpperCase()].filter(Boolean)
  return parts.length ? [...new Set(parts)].join(' · ') : `${track.type === 'audio' ? 'Track' : 'Subtitles'} ${n}`
}

/**
 * The menu's tracks: mpv's, named as the server names them when the two lists line up (the same
 * tracks in the same order: the file's own, then subtitle files), else as mpv names them.
 */
export function matchTracks(
  tracks: MpvTrack[],
  play: Pick<ExternalPlay, 'audioStreams' | 'subtitleStreams'>
): { audio: PlayerTrack[]; subtitles: PlayerTrack[]; audioIndex: Map<number, number>; subtitleIndex: Map<number, number> } {
  const audio = tracks.filter((t) => t.type === 'audio')
  const subs = tracks.filter((t) => t.type === 'sub')
  const serverSubs = [...play.subtitleStreams.filter((s) => !s.url), ...play.subtitleStreams.filter((s) => s.url)]
  const audioMatch = audio.length === play.audioStreams.length
  const subsMatch = subs.length === serverSubs.length
  const audioIndex = new Map<number, number>()
  const subtitleIndex = new Map<number, number>()
  if (audioMatch) audio.forEach((t, i) => audioIndex.set(play.audioStreams[i].index, t.id))
  if (subsMatch) subs.forEach((t, i) => subtitleIndex.set(serverSubs[i].index, t.id))
  return {
    audio: audio.map((t, i) => ({ id: t.id, name: audioMatch ? play.audioStreams[i].name : mpvName(t, i + 1) })),
    subtitles: subs.map((t, i) => ({ id: t.id, name: subsMatch ? serverSubs[i].name : mpvName(t, i + 1) })),
    audioIndex,
    subtitleIndex
  }
}

/** The controller button's panel: each shortcut, as the pictures of `family`'s buttons (their names where there's no picture). */
export function shortcutList(controls: Controls, family: ControllerFamily, combos: Combos = DEFAULT_COMBOS): PlayerShortcut[] {
  const button = (index: number): PlayerShortcut['icons'][number] => {
    const icon = buttonIcon(index, family)
    return icon ? { name: icon.name, wide: icon.wide, mark: icon.mark } : { text: buttonName(index, family) }
  }
  return [
    { icons: [button(controls.select)], what: 'Play / pause' },
    { icons: [{ name: 'dpad_leftright' }], what: 'Move along these buttons, or scrub on the seek bar' },
    { icons: [{ name: 'dpad_all' }], what: 'Up to the seek bar, down to these buttons' },
    { icons: [button(controls.sideBar), button(controls.controlsGuide)], what: '10 seconds back / on' },
    { icons: [button(controls.favorite)], what: 'Audio & subtitles' },
    { icons: [button(controls.back)], what: 'Stop' },
    { icons: [button(combos.closeApp[0]), button(combos.closeApp[1])], what: 'Held: stop, back to pistonTV' }
  ]
}

/** A controller button (standard index) → what it does in the player, from Settings → Controller. */
function padInput(controls: Controls, button: number): PlayerInput | null {
  if (button === controls.select) return 'select'
  if (button === controls.back) return 'back'
  if (button === controls.favorite) return 'tracks'
  if (button === controls.sideBar) return 'skipBack'
  if (button === controls.controlsGuide) return 'skipOn'
  return null
}

/**
 * Plays it in mpv until it's closed. Resolves with where it stopped, or null if mpv couldn't be
 * run or didn't play anything (so the caller can play it in the page instead).
 */
/** Pauses the film or show playing in mpv, if one is (the Claude and Translate apps opening). */
let pausePlaying: (() => void) | null = null
export function pauseExternal(): void {
  pausePlaying?.()
}

export async function playInMpv(play: ExternalPlay, hooks: PlayerHooks): Promise<number | null> {
  const { log } = hooks
  let fonts: OsdFonts
  try {
    if (!flatpakInstalled(MPV)) await installFlatpak(MPV, 'mpv', hooks.report ?? (() => undefined))
    await mkdir(CONFIG_DIR, { recursive: true })
    await writeFile(join(CONFIG_DIR, 'input.conf'), INPUT_CONF)
    await writeFile(join(CONFIG_DIR, 'mpv.conf'), '# pistonTV passes its settings on the command line.\n')
    fonts = await installFonts(log)
    await mkdir(RUNTIME_DIR, { recursive: true })
  } catch (err) {
    log(`player: mpv setup failed: ${err}`)
    return null
  }
  const socket = join(RUNTIME_DIR, `vaportv-${process.pid}.sock`)
  await rm(socket, { force: true })

  const start = play.startSeconds > 5 ? Math.floor(play.startSeconds) : 0
  const subStyle = subtitleStyleOf((await loadConfig().catch(() => undefined))?.subtitleStyle)
  const args = [
    'run',
    // X11, not Wayland: gamescope tells apps apart by X window properties (see above).
    '--nosocket=wayland',
    '--die-with-parent',
    ...(play.readable ? [`--filesystem=${play.readable}:ro`] : []),
    MPV,
    `--config-dir=${CONFIG_DIR}`,
    `--input-ipc-server=${socket}`,
    '--input-default-bindings=no',
    '--input-builtin-bindings=no',
    '--input-cursor=no',
    // A held key repeats (REPEATING) at a controller's pace (padInput.ts: 400 ms, then every 130), not mpv's 40 a second.
    '--input-ar-delay=400',
    '--input-ar-rate=8',
    '--cursor-autohide=always',
    '--osc=no',
    '--osd-level=0',
    '--x11-name=vaportv-player',
    '--title=pistonTV',
    '--fullscreen',
    '--force-window=immediate',
    '--background-color=#000000',
    '--keep-open=no',
    '--idle=no',
    '--hwdec=auto-safe',
    '--vo=gpu-next',
    // Reads well ahead (two minutes, up to 1 GiB), so a slow stretch of the network doesn't stop the picture.
    '--cache=yes',
    '--cache-secs=120',
    '--demuxer-max-bytes=1GiB',
    '--demuxer-readahead-secs=120',
    '--network-timeout=30',
    `--osd-fonts-dir=${FONTS_DIR}`,
    `--sub-fonts-dir=${FONTS_DIR}`,
    // The saved font and background (subtitleStyle.ts; the menu's Style column changes them as it plays).
    ...subtitleProperties(subStyle, fonts.body).map(([name, value]) => `--${name}=${value}`),
    '--sub-bold=no',
    // The page's 46 px subtitles: mpv's size is in 720p units, of the font's whole line height (Bricolage's is 1.56 em).
    '--sub-font-size=48',
    '--sub-margin-y=40',
    '--msg-level=all=warn',
    `--force-media-title=${play.title}`,
    ...(start ? [`--start=${start}`] : []),
    ...play.subtitleStreams.filter((s) => s.url).map((s) => `--sub-file=${s.url}`),
    play.url
  ]
  const child = spawn('flatpak', args, { stdio: ['ignore', 'pipe', 'pipe'] })
  const opened = Date.now()
  let running = true
  const quiet = (line: string): string => line.replace(/api_key=[^&\s]+/g, 'api_key=***')
  const logOutput = (chunk: Buffer): void => {
    for (const line of chunk.toString().split(/[\r\n]+/)) {
      if (line.trim() && !/Not sharing "\/esp"|radv is not a conformant/.test(line)) log(`player: mpv: ${quiet(line.trim())}`)
    }
  }
  child.stdout.on('data', logOutput)
  child.stderr.on('data', logOutput)
  const exited = new Promise<number | null>((resolve) => {
    child.on('error', (err) => {
      log(`player: could not run mpv: ${err}`)
      resolve(-1)
    })
    child.on('exit', (code) => resolve(code))
  })
  void exited.then(() => (running = false))

  let state: PlayerState = initialState(play.title, play.subtitle, Date.now(), subStyle)
  const pad = padId(await readFile('/proc/bus/input/devices', 'utf8').catch(() => ''))
  state.shortcuts = shortcutList(hooks.controls, pad ? controllerFamily(pad) : 'xbox', hooks.combos)
  if (play.durationSeconds) state.duration = play.durationSeconds
  state.position = start
  let started = false
  let lastReport = 0
  let shown = ''
  let tracksPicked = false
  /** mpv's track ids → the server's stream indexes (where the two lists line up). */
  let audioToServer = new Map<number, number>()
  let subtitleToServer = new Map<number, number>()
  let stopPads = (): void => undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const ipc = new MpvIpc(
    (event) => onEvent(event),
    () => undefined
  )

  const draw = (): void => {
    const ass = renderOsd(state, Date.now(), fonts)
    if (ass === shown) return
    shown = ass
    ipc.send('osd-overlay', 1, ass ? 'ass-events' : 'none', ass, OSD_W, OSD_H, 0, false, false)
  }

  const run = (commands: PlayerCommand[]): void => {
    for (const c of commands) {
      if ('seek' in c) {
        state = { ...state, loading: true }
        ipc.send('seek', c.seek, 'absolute')
      } else if ('pause' in c) {
        ipc.send('set_property', 'pause', c.pause)
        if (started) hooks.onPosition('progress', state.position, c.pause)
      } else if ('audio' in c || 'subtitle' in c) {
        if ('audio' in c) ipc.send('set_property', 'aid', c.audio)
        else ipc.send('set_property', 'sid', c.subtitle ?? 'no')
        // Remembered for next time, as the server knows them.
        hooks.onTracks?.(state.aid === null ? undefined : audioToServer.get(state.aid), state.sid === null ? -1 : subtitleToServer.get(state.sid))
      }
      else if ('subtitleStyle' in c) {
        for (const [name, value] of subtitleProperties(c.subtitleStyle, fonts.body)) ipc.send('set_property', name, value)
        void saveConfig({ subtitleStyle: c.subtitleStyle }).catch((err) => log(`player: couldn't save the subtitle style: ${err}`))
      } else if ('stop' in c) ipc.send('quit')
    }
  }

  const input = (what: PlayerInput): void => {
    const [next, commands] = handle(state, what, Date.now())
    state = next
    run(commands)
    draw()
  }

  // Time passing: the bar hiding, a scrub settling, the spinner turning (quicker while it shows).
  const loop = (): void => {
    const [next, commands] = tick(state, Date.now())
    state = next
    run(commands)
    draw()
    timer = setTimeout(loop, state.loading ? 40 : 200)
  }

  const onEvent = (event: MpvEvent): void => {
    if (event.event === 'client-message' && event.args?.[0] === 'vtv') {
      input(event.args[1] as PlayerInput)
      return
    }
    if (event.event === 'playback-restart') {
      state = { ...state, loading: false }
      if (!started) {
        started = true
        lastReport = Date.now()
        hooks.onPosition('start', state.position, state.paused)
        log(`player: playing ${play.title} in mpv`)
      }
      return
    }
    if (event.event === 'seek') {
      state = { ...state, loading: true }
      return
    }
    if (event.event !== 'property-change') return
    const data = event.data
    switch (event.name) {
      case 'time-pos':
        if (typeof data === 'number') {
          state = { ...state, position: data }
          if (started && Date.now() - lastReport >= REPORT_MS) {
            lastReport = Date.now()
            hooks.onPosition('progress', data, state.paused)
          }
        }
        break
      case 'duration':
        if (typeof data === 'number' && data > 0) {
          state = { ...state, duration: data }
          hooks.onDuration?.(data)
        }
        break
      case 'pause':
        state = { ...state, paused: data === true }
        break
      case 'paused-for-cache':
        if (data === true) state = { ...state, loading: true }
        else if (data === false && started) state = { ...state, loading: false }
        break
      case 'aid':
        state = { ...state, aid: typeof data === 'number' ? data : null }
        break
      case 'sid':
        state = { ...state, sid: typeof data === 'number' ? data : null }
        break
      case 'track-list': {
        if (!Array.isArray(data)) break
        const matched = matchTracks(data as MpvTrack[], play)
        state = { ...state, audio: matched.audio, subtitles: matched.subtitles }
        audioToServer = new Map([...matched.audioIndex].map(([server, mpv]) => [mpv, server]))
        subtitleToServer = new Map([...matched.subtitleIndex].map(([server, mpv]) => [mpv, server]))
        // Once the file's open: the server's picks (the user's language preferences), where they can be matched.
        if (!tracksPicked && (matched.audio.length || matched.subtitles.length)) {
          tracksPicked = true
          const aid = play.audio !== undefined ? matched.audioIndex.get(play.audio) : undefined
          if (aid !== undefined) ipc.send('set_property', 'aid', aid)
          if (play.subtitleTrack === -1) ipc.send('set_property', 'sid', 'no')
          else if (play.subtitleTrack !== undefined) {
            const sid = matched.subtitleIndex.get(play.subtitleTrack)
            if (sid !== undefined) ipc.send('set_property', 'sid', sid)
          }
        }
        break
      }
      case 'window-id':
        if (typeof data === 'number' && STEAMTV_APPID !== null) {
          xprop(process.env.DISPLAY, ['-id', String(data), '-f', 'STEAM_GAME', '32c', '-set', 'STEAM_GAME', String(STEAMTV_APPID)])
            .then(() => log(`player: mpv's window ${data} tagged as pistonTV's`))
            .catch((err) => log(`player: couldn't tag mpv's window: ${err}`))
        }
        break
    }
    draw()
  }

  try {
    await ipc.connect(socket, CONNECT_TIMEOUT_MS, () => running)
  } catch (err) {
    log(`player: couldn't reach mpv: ${err}`)
    child.kill('SIGTERM')
    const code = await exited
    log(`player: mpv exited (${code}) before it could be reached`)
    return null
  }
  ;['time-pos', 'duration', 'pause', 'paused-for-cache', 'aid', 'sid', 'track-list', 'window-id'].forEach((name, i) => ipc.observe(i + 1, name))
  draw()
  loop()
  stopPads = readPads(
    {
      button: (button) => {
        const what = padInput(hooks.controls, button)
        if (what) input(what)
      },
      direction: (direction: PadDirection) => input(direction)
    },
    log
  )

  pausePlaying = () => run([{ pause: true }])
  const code = await exited
  pausePlaying = null
  stopPads()
  clearTimeout(timer)
  ipc.close()
  await rm(socket, { force: true }).catch(() => undefined)
  log(`player: mpv closed (exit ${code}) at ${Math.round(state.position)} s`)
  if (!started) return code !== 0 && Date.now() - opened < FAILED_WITHIN_MS ? null : start
  hooks.onPosition('stop', state.position, false)
  return state.position
}
