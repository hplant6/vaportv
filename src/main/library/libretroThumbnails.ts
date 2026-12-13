import { existsSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { EmulatedGame } from './emulated'
import { normalizeName } from './steamgriddb'

// The libretro thumbnail library (what RetroArch shows): box art, and flyers for arcade
// games, named exactly after the No-Intro/Redump dump or MAME's name for the set. Free
// and keyless; a second source when SteamGridDB has no cover.

const SERVER = 'https://thumbnails.libretro.com'
// The same collection as GitHub repositories (one per set: "Nintendo - Wii" is Nintendo_-_Wii),
// which the server above is built from. Pictures come from there: the server's been known to go
// missing (every listing and picture a 404, late 2026). Its listings, through GitHub's API (60
// requests an hour without signing in; each set's is fetched once a week), when the server's are gone.
/** Before a listed name: a link to another picture (GitHub's listings mark them). */
const LINK = '\u2192'
const unlink = (name: string): string => (name.startsWith(LINK) ? name.slice(LINK.length) : name)

const GITHUB_RAW = 'https://raw.githubusercontent.com/libretro-thumbnails'
const GITHUB_API = 'https://api.github.com/repos/libretro-thumbnails'
const repo = (system: string): string => system.replace(/ /g, '_')

/** A set's box art names from its GitHub repository (its Named_Boxarts folder). */
async function githubListing(system: string): Promise<string[]> {
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`${GITHUB_API}/${encodeURIComponent(repo(system))}/git/trees/${path}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(30000)
    })
    if (!res.ok) throw new Error(`libretro thumbnails: ${system} on GitHub ${res.status}`)
    return (await res.json()) as T
  }
  const root = await get<{ tree: { path: string; sha: string }[] }>('HEAD')
  const folder = root.tree.find((t) => t.path === 'Named_Boxarts')
  if (!folder) return []
  const boxarts = await get<{ tree: { path: string; mode: string }[] }>(folder.sha)
  // Links (mode 120000: one region's picture standing in for another's) are marked with LINK, so the
  // Artwork window can leave them out (its previews load them as they are: the link's text).
  return boxarts.tree.flatMap((t) => (t.path.endsWith('.png') ? [`${t.mode === '120000' ? LINK : ''}${t.path.slice(0, -4)}`] : []))
}
const listingsDir = (): string => process.env.STEAMTV_THUMBNAIL_CACHE ?? join(homedir(), '.cache', 'steamtv', 'libretro-thumbnails')
const LISTING_TTL = 7 * 24 * 60 * 60 * 1000

/** The thumbnail sets for each platform, best first. Switch has none. */
const SYSTEMS: Record<string, string[]> = {
  gamecube: ['Nintendo - GameCube'],
  wii: ['Nintendo - Wii'],
  ps2: ['Sony - PlayStation 2'],
  xbox: ['Microsoft - Xbox'],
  dreamcast: ['Sega - Dreamcast'],
  n64: ['Nintendo - Nintendo 64'],
  saturn: ['Sega - Saturn'],
  nes: ['Nintendo - Nintendo Entertainment System'],
  snes: ['Nintendo - Super Nintendo Entertainment System'],
  genesis: ['Sega - Mega Drive - Genesis'],
  sega32x: ['Sega - 32X'],
  segacd: ['Sega - Mega-CD - Sega CD'],
  neogeocd: ['SNK - Neo Geo CD'],
  pcfx: ['NEC - PC-FX'],
  mastersystem: ['Sega - Master System - Mark III'],
  tg16: ['NEC - PC Engine - TurboGrafx 16', 'NEC - PC Engine SuperGrafx'],
  tgcd: ['NEC - PC Engine CD - TurboGrafx-CD'],
  gb: ['Nintendo - Game Boy'],
  gbc: ['Nintendo - Game Boy Color', 'Nintendo - Game Boy'],
  gba: ['Nintendo - Game Boy Advance'],
  lynx: ['Atari - Lynx'],
  gamegear: ['Sega - Game Gear'],
  nds: ['Nintendo - Nintendo DS'],
  n3ds: ['Nintendo - Nintendo 3DS'],
  atari7800: ['Atari - 7800'],
  jaguar: ['Atari - Jaguar'],
  psx: ['Sony - PlayStation'],
  psp: ['Sony - PlayStation Portable'],
  wiiu: ['Nintendo - Wii U'],
  ps3: ['Sony - PlayStation 3'],
  ps4: ['Sony - PlayStation 4'],
  psvita: ['Sony - PlayStation Vita'],
  xbox360: ['Microsoft - Xbox 360'],
  // No libretro database of their own: MAME's art covers them.
  model2: ['MAME'],
  model3: ['MAME'],
  atomiswave: ['Atomiswave', 'MAME'],
  naomi: ['Sega - Naomi', 'MAME'],
  naomi2: ['Sega - Naomi 2', 'MAME'],
  cps: ['FBNeo - Arcade Games', 'MAME'],
  neogeo: ['SNK - Neo Geo', 'FBNeo - Arcade Games', 'MAME'],
  arcade: ['MAME', 'FBNeo - Arcade Games']
}

/** The libretro database names for a platform (what RetroArch's core info files list too), best first. */
export function libretroSystems(platform: string): string[] {
  return SYSTEMS[platform] ?? []
}

/** File names swap these characters for "_" ("Street Fighter II: …" → "Street Fighter II_ …"). */
export function thumbnailName(name: string): string {
  return name.replace(/[&*/:`<>?\\|"]/g, '_')
}

export interface Thumbnail {
  name: string
  url: string
}

const listings = new Map<string, Promise<string[]>>()

/** Every box art name in a set (without .png), from the server's folder listing; kept a week. */
function listing(system: string): Promise<string[]> {
  let names = listings.get(system)
  if (!names) {
    names = loadListing(system).catch((err) => {
      listings.delete(system)
      throw err
    })
    listings.set(system, names)
  }
  return names
}

async function loadListing(system: string): Promise<string[]> {
  const file = join(listingsDir(), `${system.replace(/[^\w -]/g, '_')}.json`)
  if (existsSync(file) && Date.now() - (await stat(file)).mtimeMs < LISTING_TTL) {
    return JSON.parse(await readFile(file, 'utf8')) as string[]
  }
  // Kept a week, but an old one beats none: the server's been known to go missing (all 404s).
  const stale = async (err: Error): Promise<string[]> => {
    if (!existsSync(file)) throw err
    return JSON.parse(await readFile(file, 'utf8')) as string[]
  }
  const fromServer = async (): Promise<string[]> => {
    const res = await fetch(`${SERVER}/${encodeURIComponent(system)}/Named_Boxarts/`, { signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`libretro thumbnails: ${system} listing ${res.status}`)
    const html = await res.text()
    return [...html.matchAll(/href="([^"]+)\.png"/g)].map((m) => decodeURIComponent(m[1]))
  }
  // The server, else GitHub, else the old listing.
  const names = await fromServer()
    .catch(() => githubListing(system))
    .catch((err: Error) => err)
  if (names instanceof Error) return stale(names)
  await mkdir(listingsDir(), { recursive: true })
  await writeFile(file, JSON.stringify(names))
  return names
}

const thumbnail = (system: string, name: string): Thumbnail => ({
  name,
  url: `${GITHUB_RAW}/${encodeURIComponent(repo(system))}/master/Named_Boxarts/${encodeURIComponent(name)}.png`
})

/** "Capcom vs. SNK 2 EO (USA)" → "capcom vs snk 2 eo": a name without its tags, for comparing. */
const baseName = (name: string): string => normalizeName(name.replace(/\s*[([].*$/, ''))

/** USA and World releases first, then Europe, then the rest. */
function regionRank(name: string): number {
  if (/\((USA|World)/.test(name)) return 0
  if (/\(Europe/.test(name)) return 1
  return 2
}

/**
 * The game's box art, when one is named for it: its exact dump or set name first,
 * else the one release with exactly its title (USA or World preferred).
 */
export async function libretroCover(game: EmulatedGame): Promise<Thumbnail | null> {
  const systems = SYSTEMS[game.platform] ?? []
  for (const system of systems) {
    // A link's fine here: the download follows it (webCover).
    const names = new Set((await listing(system).catch(() => [] as string[])).map(unlink))
    for (const exact of game.thumbnailNames ?? []) {
      const name = thumbnailName(exact)
      if (names.has(name)) return thumbnail(system, name)
    }
  }
  const wanted = baseName(game.artTitle ?? game.title)
  for (const system of systems) {
    const same = (await listing(system).catch(() => [] as string[])).filter((name) => baseName(unlink(name)) === wanted)
    // Pictures of their own before links to them, then by region.
    const isLink = (name: string): number => (name.startsWith(LINK) ? 1 : 0)
    if (same.length) return thumbnail(system, unlink(same.sort((a, b) => isLink(a) - isLink(b) || regionRank(unlink(a)) - regionRank(unlink(b)))[0]))
  }
  return null
}

/** Box art whose names contain every word of `query`, for picking by hand. */
export async function libretroCovers(game: EmulatedGame, query?: string): Promise<Thumbnail[]> {
  const words = normalizeName(query ?? game.artTitle ?? game.title).split(' ').filter(Boolean)
  const found: Thumbnail[] = []
  for (const system of SYSTEMS[game.platform] ?? []) {
    for (const name of await listing(system).catch(() => [] as string[])) {
      // Links show as their text in the picker's previews; the picture they point to is listed too.
      if (name.startsWith(LINK)) continue
      const normal = ` ${normalizeName(name)} `
      if (words.every((word) => normal.includes(` ${word} `))) found.push(thumbnail(system, name))
      if (found.length >= 60) return found
    }
  }
  return found
}

/** Whether there's a thumbnail set for the platform at all. */
export const hasLibretroThumbnails = (platform: string): boolean => (SYSTEMS[platform]?.length ?? 0) > 0

// Games the thumbnails don't have, remembered (as SteamGridDB's misses are) so they aren't
// looked for again every launch, which would bring the artwork indicator up each time.
// Looked for again after a fortnight: the collection keeps growing.

const MISS_RETRY = 14 * 24 * 60 * 60 * 1000
let misses: Promise<Record<string, number>> | null = null
let missTimer: ReturnType<typeof setTimeout> | null = null

const missesFile = (): string => join(listingsDir(), 'misses.json')

function loadMisses(): Promise<Record<string, number>> {
  misses ??= readFile(missesFile(), 'utf8')
    .then((text) => JSON.parse(text) as Record<string, number>)
    .catch(() => ({}))
  return misses
}

/** Not found in the thumbnails recently. */
export async function libretroMissed(artKey: string, now = Date.now()): Promise<boolean> {
  const at = (await loadMisses())[artKey]
  return at !== undefined && now - at < MISS_RETRY
}

/**
 * Not found: remembered, but only when every listing for its console loaded (offline, every
 * game would look missing).
 */
export async function noteLibretroMiss(game: EmulatedGame, now = Date.now()): Promise<void> {
  for (const system of SYSTEMS[game.platform] ?? []) {
    const names = await listing(system).catch(() => [] as string[])
    if (!names.length) return
  }
  const all = await loadMisses()
  all[game.artKey] = now
  missTimer ??= setTimeout(() => {
    missTimer = null
    void mkdir(listingsDir(), { recursive: true }).then(() => writeFile(missesFile(), JSON.stringify(all)))
  }, 2000)
}

/** Per console this run: whether its listings load (the server's been known to go missing). */
const available = new Map<string, Promise<boolean>>()

/**
 * Whether the thumbnails can be searched for this console now: every listing for it loads. Asked
 * once a run, so a server that's down isn't asked again for every game (nor counted as artwork
 * on its way in the indicator).
 */
export function libretroAvailable(platform: string): Promise<boolean> {
  let ok = available.get(platform)
  if (!ok) {
    const systems = SYSTEMS[platform] ?? []
    ok = Promise.all(systems.map((system) => listing(system).then((names) => names.length > 0, () => false))).then(
      (all) => systems.length > 0 && all.every(Boolean)
    )
    available.set(platform, ok)
  }
  return ok
}
