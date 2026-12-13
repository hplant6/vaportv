import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { SpotlightDetails } from '../shared/types'
import type { Config } from './config'
import { artUrl } from './library/art'
import type { EmulatedGame } from './library/emulated'
import { defaultMedia, gameMedia, gameText } from './library/esde'
import { steamTrailer, wantSteamTrailer } from './library/steamTrailers'
import { libretroSnap } from './library/libretroSnaps'
import { emulatedGames, hasSteam, steamRoot } from './library/recents'
import { activeUserDir, steamGameHero, steamGames } from './library/steam'

// The Spotlight layout's big picture, logo and description for the game the cursor's on, asked
// for once the cursor settles. Steam games (and games added to Steam): their hero banner and logo
// (custom ones from Steam's grid folder, else Steam's own), and the store's short description, asked
// once per game and kept. Other games' heroes come with their cards (RecentItem.hero).

const SUMMARIES = join(homedir(), '.local', 'share', 'steamtv', 'steam-summaries.json')
/** A game the store had nothing on is asked again after this long. */
const RETRY_MS = 30 * 24 * 60 * 60 * 1000

interface Summary {
  text?: string
  at: number
}

let summaries: Record<string, Summary> | null = null
const asking = new Map<string, Promise<string | undefined>>()

async function loadSummaries(): Promise<Record<string, Summary>> {
  if (!summaries) {
    try {
      const parsed = JSON.parse(await readFile(SUMMARIES, 'utf8'))
      summaries = parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      summaries = {}
    }
  }
  return summaries!
}

async function saveSummaries(): Promise<void> {
  await mkdir(dirname(SUMMARIES), { recursive: true })
  await writeFile(`${SUMMARIES}.tmp`, JSON.stringify(summaries))
  await rename(`${SUMMARIES}.tmp`, SUMMARIES)
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

/** The store's description as plain text: no tags, entities read, on one line. */
export function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (all, code: string) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
        return Number.isFinite(n) ? String.fromCodePoint(n) : all
      }
      return ENTITIES[code.toLowerCase()] ?? all
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** The store's answer: the app's short description, if it has one. */
export function parseSummary(appid: string, body: unknown): string | undefined {
  const entry = (body as Record<string, { success?: boolean; data?: { short_description?: string } }> | null)?.[appid]
  const text = entry?.success ? plainText(entry.data?.short_description ?? '') : ''
  return text || undefined
}

/** A Steam game's short description from the store, asked for once and kept. Only the app id is sent. */
async function steamSummary(appid: string): Promise<string | undefined> {
  const known = await loadSummaries()
  const entry = known[appid]
  if (entry && (entry.text || Date.now() - entry.at < RETRY_MS)) return entry.text
  let pending = asking.get(appid)
  if (!pending) {
    pending = (async () => {
      const response = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic&l=english`).catch(() => null)
      // Refused or offline: nothing this time, asked again later.
      if (!response?.ok) return undefined
      const text = parseSummary(appid, await response.json().catch(() => null))
      known[appid] = { text, at: Date.now() }
      await saveSummaries().catch(() => {})
      return text
    })().finally(() => asking.delete(appid))
    asking.set(appid, pending)
  }
  return pending
}

/** The details for the item with this id (a card's), as far as they're known. */
export async function spotlightDetails(config: Config, id: string): Promise<SpotlightDetails> {
  const steam = /^(steam|shortcut):(\d+)$/.exec(id)
  if (!steam) return consoleDetails(config, id)
  if (!hasSteam(config)) return {}
  const [, kind, appid] = steam
  const root = steamRoot(config)
  const userDir = await activeUserDir(root)
  const art = userDir ? await steamGameHero(root, userDir, appid) : {}
  // Games added to Steam from elsewhere aren't in its store.
  const description = kind === 'steam' ? await steamSummary(appid) : undefined
  return {
    backdrop: art.hero && artUrl(art.hero),
    logo: art.logo && artUrl(art.logo),
    description,
    ...(kind === 'steam' ? await steamVideo(config, appid) : {})
  }
}

/**
 * A Steam game's clip for the board and TV: ES-DE's, where it scraped one (by the game's name), else the trailer
 * pistonTV fetched from Steam's store (library/steamTrailers.ts; asked for first now, if it hasn't one yet), else the
 * Steam commercial (the Alpha theme's default media) meanwhile.
 */
async function steamVideo(config: Config, appid: string): Promise<Pick<SpotlightDetails, 'video' | 'videoIsDefault'>> {
  const root = steamRoot(config)
  const userDir = await activeUserDir(root)
  const game = userDir ? (await steamGames(root, userDir).catch(() => [])).find((g) => g.appid === appid) : undefined
  const id = `steam:${appid}`
  const scraped = game ? (await gameMedia({ id, title: game.title, platform: 'steam' }, ['videos']).catch(() => ({}) as Awaited<ReturnType<typeof gameMedia>>)).videos : undefined
  if (scraped) return { video: artUrl(scraped) }
  const trailer = steamTrailer(appid)
  if (trailer) return { video: artUrl(trailer) }
  if (game && config.steamTrailers !== false) wantSteamTrailer(appid)
  const commercial = defaultMedia({ id, platform: 'steam' }, 'videos')
  return commercial ? { video: artUrl(commercial), videoIsDefault: true } : {}
}

// Console games: a screenshot of the game in play (the libretro thumbnails' Named_Snaps) as the
// banner, when the card has no hero of its own. The game list is looked through, not rescanned, for
// every game the cursor settles on: kept a few minutes.

const GAMES_TTL = 5 * 60 * 1000
let games: { at: number; byId: Promise<Map<string, EmulatedGame>> } | null = null

function gameById(config: Config, id: string): Promise<EmulatedGame | undefined> {
  if (!games || Date.now() - games.at > GAMES_TTL) {
    const byId = emulatedGames(config).then((all) => new Map(all.map((game) => [game.id, game])))
    byId.catch(() => (games = null))
    games = { at: Date.now(), byId }
  }
  return games.byId.then((map) => map.get(id))
}

// What ES-DE scraped goes first: its description, its logo (marquee), and its screenshot ahead of the
// libretro one (which may mean a download). Its fanart comes with the card already (RecentItem.hero).
async function consoleDetails(config: Config, id: string): Promise<SpotlightDetails> {
  const game = await gameById(config, id).catch(() => undefined)
  if (!game) return {}
  const [media, about] = await Promise.all([gameMedia(game, ['marquees', 'screenshots', 'titlescreens', 'videos']).catch(() => ({}) as Awaited<ReturnType<typeof gameMedia>>), gameText(game).catch(() => undefined)])
  const snap = media.screenshots ?? (await libretroSnap(game))
  // None scraped: the console's own commercial (the Alpha theme's default media).
  const video = media.videos ?? defaultMedia(game, 'videos')
  // Every picture of it in play, for Game art: Screenshot's slideshow on the scene's screen: its title screen first.
  const screenshots = [media.titlescreens, snap].filter((path): path is string => !!path).map(artUrl)
  return {
    ...(snap ? { backdrop: artUrl(snap), snap: true } : {}),
    logo: media.marquees && artUrl(media.marquees),
    screenshot: snap ? artUrl(snap) : undefined,
    video: video && artUrl(video),
    ...(video && !media.videos ? { videoIsDefault: true } : {}),
    screenshots,
    description: about?.description,
    developer: about?.developer ?? about?.publisher,
    players: about?.players,
    rating: about?.rating
  }
}
