import { existsSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { childObject, childString, parseBinaryVdf, parseTextVdf, type VdfObject } from './vdf'

export interface Played {
  /** `steam:<appid>` or `shortcut:<appid>` */
  id: string
  title: string
  /** Platform key for the card's footer logo. */
  platform: string
  /** Unix seconds. */
  lastPlayed: number
  /** Total minutes played, where known. */
  playtime?: number
  /** Absolute paths to local art, when Steam has any. */
  art: { portrait?: string; wide?: string }
}

// Installed "apps" that are really runtimes and tools; Steam records play times for them too.
const TOOLS = /^(Proton|Steam Linux Runtime|Steamworks Common Redistributables|SteamVR)\b/i

/** The Steam user whose localconfig.vdf was written most recently. */
export async function activeUserDir(steamRoot: string): Promise<string | null> {
  const root = join(steamRoot, 'userdata')
  let best: { dir: string; mtime: number } | null = null
  for (const id of await readdir(root).catch(() => [])) {
    if (!/^\d+$/.test(id) || id === '0') continue
    const mtime = await stat(join(root, id, 'config', 'localconfig.vdf')).then((s) => s.mtimeMs, () => 0)
    if (mtime && (!best || mtime > best.mtime)) best = { dir: join(root, id), mtime }
  }
  return best?.dir ?? null
}

async function libraryFolders(steamRoot: string): Promise<string[]> {
  const folders = new Set([join(steamRoot, 'steamapps')])
  try {
    const vdf = parseTextVdf(await readFile(join(steamRoot, 'steamapps', 'libraryfolders.vdf'), 'utf8'))
    for (const entry of Object.values(childObject(vdf, 'libraryfolders') ?? {})) {
      const path = typeof entry === 'object' ? childString(entry, 'path') : undefined
      if (path && existsSync(join(path, 'steamapps'))) folders.add(join(path, 'steamapps'))
    }
  } catch {
    // Only the default library, then.
  }
  return [...folders]
}

/** Installed games by app id, with their names and install folders, from every library folder. */
async function installedGames(steamRoot: string): Promise<Map<string, { name: string; dir?: string }>> {
  const games = new Map<string, { name: string; dir?: string }>()
  for (const folder of await libraryFolders(steamRoot)) {
    for (const file of await readdir(folder).catch(() => [])) {
      const match = /^appmanifest_(\d+)\.acf$/.exec(file)
      if (!match) continue
      const manifest = parseTextVdf(await readFile(join(folder, file), 'utf8').catch(() => ''))
      const name = childString(manifest, 'AppState', 'name')
      const installDir = childString(manifest, 'AppState', 'installdir')
      if (name && !TOOLS.test(name)) games.set(match[1], { name, dir: installDir ? join(folder, 'common', installDir) : undefined })
    }
  }
  return games
}

const PORTRAIT = ['library_600x900.jpg', 'library_capsule.jpg']
const WIDE = ['library_header.jpg', 'header.jpg', 'library_hero.jpg']

/**
 * Finds a librarycache image. Older games keep it at the top of the app's folder;
 * newer ones keep each image in a hashed subfolder.
 */
export async function findCached(dir: string, names: string[]): Promise<string | undefined> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const name of names) {
    if (entries.some((e) => e.isFile() && e.name === name)) return join(dir, name)
    for (const sub of entries.filter((e) => e.isDirectory())) {
      const path = join(dir, sub.name, name)
      if (existsSync(path)) return path
    }
  }
  return undefined
}

/** Custom art set in Steam's library (grid folder): `<id>p` portrait, `<id>` wide. */
function gridArt(gridDir: string, id: string): { portrait?: string; wide?: string } {
  const find = (base: string): string | undefined =>
    ['.png', '.jpg', '.jpeg', '.webp'].map((ext) => join(gridDir, base + ext)).find((p) => existsSync(p))
  return { portrait: find(`${id}p`), wide: find(id) }
}

export interface SteamGame {
  appid: string
  title: string
  /** Unix seconds, or 0 if never played. */
  lastPlayed: number
  /** Total minutes played (Steam's count). */
  playtime: number
  /** Where it's installed: when that folder was made is when it was added, for the left bar's sort. */
  installDir?: string
}

/** Steam's per-app records for this user (last played, minutes played), by app id. */
async function localApps(userDir: string): Promise<VdfObject> {
  const config = parseTextVdf(await readFile(join(userDir, 'config', 'localconfig.vdf'), 'utf8').catch(() => ''))
  return childObject(config, 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps') ?? {}
}

/** Minutes Steam has counted for an app id (a shortcut's is filed under its id as a signed 32-bit number). */
function minutesPlayed(apps: VdfObject, id: string): number {
  const entry = apps[id]
  return Number(typeof entry === 'object' ? childString(entry, 'Playtime') : undefined) || 0
}

/** Installed Steam games (tools excluded), with when each was last played and for how long. */
export async function steamGames(steamRoot: string, userDir: string): Promise<SteamGame[]> {
  const apps = await localApps(userDir)
  const games: SteamGame[] = []
  for (const [appid, { name: title, dir }] of await installedGames(steamRoot)) {
    const entry = apps[appid]
    const lastPlayed = Number(typeof entry === 'object' ? childString(entry, 'LastPlayed') : undefined) || 0
    games.push({ appid, title, lastPlayed, playtime: minutesPlayed(apps, appid), installDir: dir })
  }
  return games
}

/** Portrait and wide art for a Steam game: custom grid art first, then Steam's library cache. */
export async function steamGameArt(steamRoot: string, userDir: string, appid: string): Promise<Played['art']> {
  const cache = join(steamRoot, 'appcache', 'librarycache', appid)
  const custom = gridArt(join(userDir, 'config', 'grid'), appid)
  return {
    portrait: custom.portrait ?? (await findCached(cache, PORTRAIT)),
    wide: custom.wide ?? (await findCached(cache, WIDE))
  }
}

export interface SteamGameFacts {
  title: string
  /** Total minutes played (Steam's count). */
  playtime: number
  /** Unix seconds, or 0 if never played. */
  lastPlayed: number
  /** Bytes the install takes. */
  bytes?: number
  /** Achievements unlocked of all there are, where the game has any. */
  achievements?: { achieved: number; total: number }
  art: Played['art']
}

/**
 * What Start shows for an installed Steam game: its install's size (the app manifest), when and
 * how long it was played (localconfig.vdf) and its achievements so far (the summary Steam keeps
 * in the user's librarycache/<appid>.json for its library page).
 */
export async function steamGameFacts(steamRoot: string, userDir: string, appid: string): Promise<SteamGameFacts | null> {
  let manifest: VdfObject | undefined
  for (const folder of await libraryFolders(steamRoot)) {
    const text = await readFile(join(folder, `appmanifest_${appid}.acf`), 'utf8').catch(() => null)
    if (text) manifest = parseTextVdf(text)
    if (manifest) break
  }
  const title = manifest && childString(manifest, 'AppState', 'name')
  if (!manifest || !title) return null
  const apps = await localApps(userDir)
  const entry = apps[appid]
  const cache = await readFile(join(userDir, 'config', 'librarycache', `${appid}.json`), 'utf8').catch(() => '')
  let achievements: SteamGameFacts['achievements']
  try {
    const sections = JSON.parse(cache) as [string, { data?: { nAchieved?: number; nTotal?: number } }][]
    const data = sections.find(([name]) => name === 'achievements')?.[1]?.data
    if (data?.nTotal) achievements = { achieved: data.nAchieved ?? 0, total: data.nTotal }
  } catch {
    // Not cached yet (Steam writes it once the game's library page has been seen): left out.
  }
  return {
    title,
    playtime: minutesPlayed(apps, appid),
    lastPlayed: Number(typeof entry === 'object' ? childString(entry, 'LastPlayed') : undefined) || 0,
    bytes: Number(childString(manifest, 'AppState', 'SizeOnDisk')) || undefined,
    achievements,
    art: await steamGameArt(steamRoot, userDir, appid)
  }
}

/** A non-Steam shortcut's last launch (unix seconds, 0 if never) and minutes played, by its 32-bit app id. */
export async function shortcutPlay(userDir: string, appid: number): Promise<{ lastPlayed: number; playtime: number }> {
  let lastPlayed = 0
  try {
    const vdf = parseBinaryVdf(await readFile(join(userDir, 'config', 'shortcuts.vdf')))
    for (const entry of Object.values(childObject(vdf, 'shortcuts') ?? {}))
      if (typeof entry === 'object' && Number(childString(entry, 'appid')) === appid) lastPlayed = Number(childString(entry, 'LastPlayTime')) || 0
  } catch {
    // No shortcuts file: never played.
  }
  return { lastPlayed, playtime: minutesPlayed(await localApps(userDir), String(appid | 0)) }
}

/** Every installed Steam game, played or not (Home's Your games, before there are Recents). */
export async function installedSteamGames(steamRoot: string, userDir: string): Promise<Played[]> {
  return Promise.all(
    (await steamGames(steamRoot, userDir)).map(async (game) => ({
      id: `steam:${game.appid}`,
      title: game.title,
      platform: 'steam',
      lastPlayed: game.lastPlayed,
      playtime: game.playtime,
      art: await steamGameArt(steamRoot, userDir, game.appid)
    }))
  )
}

export async function playedSteamGames(steamRoot: string, userDir: string): Promise<Played[]> {
  // Uninstalled games can't be launched from here, so they don't belong in Recents.
  const played = (await steamGames(steamRoot, userDir)).filter((game) => game.lastPlayed > 0)
  return Promise.all(
    played.map(async (game) => ({
      id: `steam:${game.appid}`,
      title: game.title,
      platform: 'steam',
      lastPlayed: game.lastPlayed,
      playtime: game.playtime,
      art: await steamGameArt(steamRoot, userDir, game.appid)
    }))
  )
}

// Non-Steam shortcuts that are streaming apps get that service's logo; anything
// else added to Steam (GOG games, etc.) counts as a Steam-launched game.
const SERVICES: [RegExp, string][] = [
  [/netflix/i, 'netflix'],
  [/disney/i, 'disney'],
  [/youtube|vacuumtube|smarttube/i, 'youtube'],
  [/emby/i, 'emby'],
  [/prime video|amazon/i, 'prime'],
  // Short names: matched against the whole shortcut name, so "Max Payne" isn't Max.
  [/^(hbo )?max$/i, 'max'],
  [/^hulu$/i, 'hulu'],
  [/^paramount\+?$/i, 'paramount'],
  [/^peacock$/i, 'peacock'],
  [/^tubi$/i, 'tubi'],
  [/^twitch$/i, 'twitch'],
  [/^jellyfin$/i, 'jellyfin'],
  [/^plex( htpc)?$/i, 'plex'],
  [/^kodi$/i, 'kodi']
]

/** Whether a shortcut's name is a streaming service's (an app, not a game). */
export function isServiceName(name: string): boolean {
  return SERVICES.some(([pattern]) => pattern.test(name))
}

// Shortcuts that are launchers rather than things you play.
const LAUNCHERS = /vaportv|steamtv|emulationstation|es-de/i

export async function playedShortcuts(userDir: string): Promise<Played[]> {
  let vdf: VdfObject
  try {
    vdf = parseBinaryVdf(await readFile(join(userDir, 'config', 'shortcuts.vdf')))
  } catch {
    return []
  }
  const gridDir = join(userDir, 'config', 'grid')
  const apps = await localApps(userDir)

  const played: Played[] = []
  for (const entry of Object.values(childObject(vdf, 'shortcuts') ?? {})) {
    if (typeof entry !== 'object') continue
    const title = childString(entry, 'AppName') ?? ''
    const exe = childString(entry, 'Exe') ?? ''
    const appid = Number(childString(entry, 'appid'))
    const lastPlayed = Number(childString(entry, 'LastPlayTime'))
    if (!title || !appid || !lastPlayed || LAUNCHERS.test(`${title} ${exe}`)) continue
    played.push({
      id: `shortcut:${appid}`,
      title,
      platform: SERVICES.find(([pattern]) => pattern.test(title) || pattern.test(`${title} ${exe}`))?.[1] ?? 'steam',
      lastPlayed,
      playtime: minutesPlayed(apps, String(appid | 0)),
      art: gridArt(gridDir, String(appid))
    })
  }
  return played
}

export interface ShortcutGame {
  /** The shortcut's 32-bit app id (unsigned, as shortcuts.vdf and the grid folder have it). */
  appid: number
  title: string
  /** Unix seconds, or 0 if never played. */
  lastPlayed: number
  /** Total minutes played (Steam's count). */
  playtime: number
  /** Custom art from Steam's grid folder (Heroic and SteamGridDB-style tools write it there). */
  art: Played['art']
}

/**
 * Games added to Steam as non-Steam shortcuts (Heroic's GOG/Epic/Amazon games, Lutris,
 * a Windows .exe), played or not: every shortcut but the streaming services and launchers.
 */
export async function shortcutGames(userDir: string): Promise<ShortcutGame[]> {
  let vdf: VdfObject
  try {
    vdf = parseBinaryVdf(await readFile(join(userDir, 'config', 'shortcuts.vdf')))
  } catch {
    return []
  }
  const gridDir = join(userDir, 'config', 'grid')
  const apps = await localApps(userDir)
  const games: ShortcutGame[] = []
  for (const entry of Object.values(childObject(vdf, 'shortcuts') ?? {})) {
    if (typeof entry !== 'object') continue
    const title = childString(entry, 'AppName') ?? ''
    const exe = childString(entry, 'Exe') ?? ''
    const appid = Number(childString(entry, 'appid'))
    if (!title || !appid || LAUNCHERS.test(`${title} ${exe}`) || isServiceName(title)) continue
    games.push({
      appid,
      title,
      lastPlayed: Number(childString(entry, 'LastPlayTime')) || 0,
      playtime: minutesPlayed(apps, String(appid | 0)),
      art: gridArt(gridDir, String(appid))
    })
  }
  return games
}

/**
 * A Steam game's hero (the wide, logo-free banner on its library page) and logo:
 * custom ones from the grid folder first, then Steam's library cache.
 */
export async function steamGameHero(steamRoot: string, userDir: string, appid: string): Promise<{ hero?: string; logo?: string }> {
  const cache = join(steamRoot, 'appcache', 'librarycache', appid)
  const grid = join(userDir, 'config', 'grid')
  const custom = (suffix: string): string | undefined =>
    ['.png', '.jpg', '.jpeg', '.webp'].map((ext) => join(grid, `${appid}_${suffix}${ext}`)).find((p) => existsSync(p))
  return {
    hero: custom('hero') ?? (await findCached(cache, ['library_hero.jpg'])),
    logo: custom('logo') ?? (await findCached(cache, ['logo.png']))
  }
}
