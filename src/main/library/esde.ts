import { existsSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { mainGenre } from '../../shared/genres'

// What ES-DE's scrapers saved about each game: its gamelist.xml per system (genre, release year,
// description, who made it) and the pictures and videos in its downloaded_media folder (box art,
// fanart, the logo it calls a marquee, screenshots). Read, never changed. A stand-in for scraping
// ourselves (ScreenScraper) until pistonTV has its own developer access: a game ES-DE hasn't
// scraped just has none of it.

/** ES-DE's folders for each tab's games, where its names differ (or there are several). */
const SYSTEMS: Record<string, string[]> = {
  gamecube: ['gc', 'gamecube'],
  genesis: ['genesis', 'megadrive', 'megadrivejp'],
  snes: ['snes', 'sfc'],
  jaguar: ['atarijaguar', 'jaguar'],
  lynx: ['atarilynx', 'lynx'],
  tg16: ['tg16', 'pcengine'],
  tgcd: ['tg-cd', 'pcenginecd'],
  segacd: ['segacd', 'megacd']
}

/** ES-DE's folders for a game: an arcade set's board folder (its id's), else its tab's. */
function systemsFor(game: { id: string; platform: string }): string[] {
  if (game.id.startsWith('arcade:')) return [game.id.slice('arcade:'.length, game.id.lastIndexOf('/'))]
  return SYSTEMS[game.platform] ?? [game.platform]
}

export interface GameFacts {
  genre?: string
  year?: number
}

/** All a gamelist entry says, for the Spotlight and the details. */
export interface GameText extends GameFacts {
  description?: string
  developer?: string
  publisher?: string
  players?: string
  /** 0–1. */
  rating?: number
}

interface Entry extends GameText {
  path: string
  name: string
}

/** ES-DE's own folder (~/ES-DE; STEAMTV_ESDE_HOME to point elsewhere, as the dev build does). */
function esdeHome(): string {
  return process.env.STEAMTV_ESDE_HOME ?? join(homedir(), 'ES-DE')
}

function gamelistsDir(): string {
  return process.env.STEAMTV_ESDE_GAMELISTS ?? join(esdeHome(), 'gamelists')
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function text(block: string, tag: string): string | undefined {
  const found = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1]
  return found?.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => XML_ENTITIES[e]).trim() || undefined
}

/** The <game> entries of a gamelist.xml. */
export function parseGamelist(xml: string): Entry[] {
  const entries: Entry[] = []
  for (const [, block] of xml.matchAll(/<game>([\s\S]*?)<\/game>/g)) {
    const path = text(block, 'path')
    if (!path) continue
    const year = Number(text(block, 'releasedate')?.slice(0, 4))
    const rating = Number(text(block, 'rating'))
    entries.push({
      path,
      name: text(block, 'name') ?? '',
      genre: mainGenre(text(block, 'genre')),
      year: year > 1970 && year < 2100 ? year : undefined,
      description: text(block, 'desc'),
      developer: text(block, 'developer'),
      publisher: text(block, 'publisher'),
      players: text(block, 'players'),
      rating: rating > 0 && rating <= 1 ? rating : undefined
    })
  }
  return entries
}

/** A name to match by: lower case, no extension, nothing in brackets, letters and digits only. */
export function matchKey(name: string): string {
  return name
    .replace(/\.[a-z0-9]{1,7}$/i, '')
    .replace(/[([{][^)\]}]*[)\]}]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

// Read again only when the file changes.
const cache = new Map<string, { mtime: number; entries: Entry[] }>()

async function readGamelist(system: string): Promise<Entry[]> {
  const file = join(gamelistsDir(), system, 'gamelist.xml')
  const info = await stat(file).catch(() => null)
  if (!info) return []
  const cached = cache.get(file)
  if (cached?.mtime === info.mtimeMs) return cached.entries
  const entries = parseGamelist(await readFile(file, 'utf8').catch(() => ''))
  cache.set(file, { mtime: info.mtimeMs, entries })
  return entries
}

/** A game as matched against ES-DE: its id, title and file. */
interface Lookup {
  id: string
  title: string
  path?: string
}

/** Finds each game's entry: by its file's name, else its folder's (a game in its own folder), else its title. */
function matcher<T extends { path: string; name: string }>(entries: T[]): (game: Lookup) => T | undefined {
  const byFile = new Map<string, T>()
  const byName = new Map<string, T>()
  for (const entry of entries) {
    const file = matchKey(basename(entry.path))
    const folder = matchKey(basename(entry.path.slice(0, entry.path.length - basename(entry.path).length - 1)))
    if (file && !byFile.has(file)) byFile.set(file, entry)
    if (folder && !byFile.has(folder)) byFile.set(folder, entry)
    // ES-DE keeps a game folder's or a cartridge dump's own extension in its media's names ("Cuphead.xci.mp4"):
    // matched without it too, last (never over a match above).
    const inner = matchKey(basename(entry.path).replace(/\.[a-z0-9]{1,7}$/i, ''))
    if (inner && inner !== file && !byFile.has(inner)) byFile.set(inner, entry)
    const name = matchKey(entry.name)
    if (name && !byName.has(name)) byName.set(name, entry)
  }
  return (game) => {
    const file = game.path ? matchKey(basename(game.path, extname(game.path))) : ''
    return (file && byFile.get(file)) || byName.get(matchKey(game.title))
  }
}

/** Each game's genre and year where ES-DE has them, by id: matched by its file's name, else its title. */
export async function gameFacts(platform: string, games: Lookup[]): Promise<Map<string, GameFacts>> {
  const entries = (await Promise.all((SYSTEMS[platform] ?? [platform]).map(readGamelist))).flat().filter((e) => e.genre || e.year)
  const facts = new Map<string, GameFacts>()
  if (!entries.length) return facts
  const find = matcher(entries)
  for (const game of games) {
    const entry = find(game)
    if (entry) facts.set(game.id, { genre: entry.genre, year: entry.year })
  }
  return facts
}

/** Everything ES-DE's gamelist says about one game (for the Spotlight and the details), or nothing. */
export async function gameText(game: Lookup & { platform: string }): Promise<GameText | undefined> {
  const entries = (await Promise.all(systemsFor(game).map(readGamelist))).flat()
  const entry = entries.length ? matcher(entries)(game) : undefined
  if (!entry) return undefined
  const { path: _path, name: _name, ...rest } = entry
  return rest
}

// ── Pictures and videos: downloaded_media/<system>/<kind>/<the game's file name>.<png|jpg|mp4> ──

/** The kinds pistonTV uses, by ES-DE's folder names. */
export type MediaKind = 'covers' | 'fanart' | 'marquees' | 'screenshots' | 'titlescreens' | 'videos'

const MEDIA_EXT = /\.(png|jpe?g|webp|gif|mp4|mkv|webm)$/i

/** Where ES-DE keeps its media: its setting (MediaDirectory in es_settings.xml) if set, else ~/ES-DE/downloaded_media. */
export async function mediaDir(): Promise<string> {
  if (process.env.STEAMTV_ESDE_MEDIA) return process.env.STEAMTV_ESDE_MEDIA
  const settings = await readFile(join(esdeHome(), 'settings', 'es_settings.xml'), 'utf8').catch(() => '')
  const set = settings.match(/<string name="MediaDirectory" value="([^"]*)"/)?.[1]?.trim()
  const dir = set ? set.replace(/^~(?=\/|$)/, homedir()).replace(/\/+$/, '') : ''
  return dir && existsSync(dir) ? dir : join(esdeHome(), 'downloaded_media')
}

/** Pairs of (name to match by, file) for one system's one kind, its sub-folders too. */
async function listMedia(dir: string): Promise<{ path: string; name: string }[]> {
  const found: { path: string; name: string }[] = []
  const walk = async (folder: string, depth: number): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      const path = join(folder, entry.name)
      if (entry.isDirectory() && depth < 3) await walk(path, depth + 1)
      // Matched as gamelist entries are: `path` is the file (by its name), `name` the same.
      else if (MEDIA_EXT.test(entry.name)) found.push({ path, name: entry.name })
    }
  }
  await walk(dir, 0)
  return found
}

// Each system's listing, kept a few minutes: a lookup per card must not mean a folder read per card.
const MEDIA_TTL = 5 * 60 * 1000
const mediaCache = new Map<string, { at: number; find: Promise<(game: Lookup) => { path: string } | undefined> }>()

function mediaFinder(dir: string): Promise<(game: Lookup) => { path: string } | undefined> {
  const cached = mediaCache.get(dir)
  if (cached && Date.now() - cached.at < MEDIA_TTL) return cached.find
  const find = listMedia(dir).then((files) => matcher(files))
  mediaCache.set(dir, { at: Date.now(), find })
  return find
}

export type GameMedia = Partial<Record<MediaKind, string>>

/** The files ES-DE has for a game, by kind (paths on disk). */
export async function gameMedia(game: Lookup & { platform: string }, kinds: MediaKind[] = ['covers', 'fanart', 'marquees', 'screenshots']): Promise<GameMedia> {
  const root = await mediaDir()
  const media: GameMedia = {}
  for (const system of systemsFor(game)) {
    for (const kind of kinds) {
      if (media[kind]) continue
      const found = (await mediaFinder(join(root, system, kind)))(game)
      if (found) media[kind] = found.path
    }
  }
  return media
}

/**
 * A system's own stand-in where ES-DE has nothing for the game: the Alpha theme's default media (its 'videos' are
 * each console's TV commercials), from wherever ES-DE has the theme installed: read there, never shipped with
 * pistonTV (Henry 2026-12-12). By ES-DE's system names, as its media folders are.
 */
export function defaultMediaRoot(): string {
  return join(esdeHome(), 'themes', 'alpha-es-de', 'assets', 'default-media')
}

export function defaultMedia(game: { id: string; platform: string }, kind: 'videos'): string | undefined {
  const dir = join(defaultMediaRoot(), kind)
  for (const system of systemsFor(game)) {
    const file = join(dir, `${system}.mp4`)
    if (existsSync(file)) return file
  }
  return undefined
}

/** Forgets the folder listings (after ES-DE has scraped more, say). */
export function forgetMedia(): void {
  mediaCache.clear()
}

/** Whether ES-DE has scraped anything here: a gamelist with a description, or media. Kept a minute. */
let available: { at: number; value: Promise<boolean> } | null = null
export function hasEsdeData(): Promise<boolean> {
  if (available && Date.now() - available.at < 60_000) return available.value
  const value = (async () => {
    const media = await mediaDir()
    for (const system of await readdir(media).catch(() => [])) {
      if ((await readdir(join(media, system)).catch(() => [])).length) return true
    }
    for (const system of await readdir(gamelistsDir()).catch(() => [])) {
      const xml = await readFile(join(gamelistsDir(), system, 'gamelist.xml'), 'utf8').catch(() => '')
      if (xml.includes('<desc>')) return true
    }
    return false
  })()
  available = { at: Date.now(), value }
  return value
}

