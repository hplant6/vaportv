import { startArtJob } from '../artProgress'
import { TAB_LIST } from '../../shared/tabs'
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import type { LibraryTab, RecentItem, SteamLayout } from '../../shared/types'
import type { Config } from '../config'
import { minutes, readFavorites, readHistory, readPlaytime } from '../history'
import { artUrl } from './art'
import { gameFacts, gameMedia } from './esde'
import { isoDate } from './dates'
import type { Played } from './steam'
import { hasLibretroThumbnails, libretroAvailable, libretroCover, libretroMissed, noteLibretroMiss } from './libretroThumbnails'
import { cachedArt, fetchArt, savePortrait, type ArtKind, artPending } from './steamgriddb'

// What the Switch and PS3 tabs share: games steamtv launches in an emulator,
// with art from SteamGridDB, and its own play history and favourites.

export interface EmulatedGame {
  /** `<platform>:<stable key>`, used for history, favourites and launching. */
  id: string
  title: string
  /** Platform key for the card's footer logo. */
  platform: string
  /** SteamGridDB cache key. */
  artKey: string
  /** What to search SteamGridDB for, when not the title (an arcade clone: its parent's). */
  artTitle?: string
  /** Exact names to look for in the libretro thumbnails (the dump's or MAME's), best first. */
  thumbnailNames?: string[]
  /** Local 16:9-ish art to fall back on when SteamGridDB has none (a file path). */
  localWide?: string
  /** SteamGridDB art to fetch, when more than a game's (an app's icon too). */
  artKinds?: ArtKind[]
  /** Its file (or folder): when it was added, for the left bar's sort. */
  path?: string
}

/** Games with the names they were given in Select's game options, A–Z again. Art stays keyed by the old name. */
export function withNames<T extends EmulatedGame>(config: Config, games: T[]): T[] {
  const names = config.gameTitles ?? {}
  if (!games.some((game) => names[game.id])) return games
  return games.map((game) => (names[game.id] ? { ...game, title: names[game.id] } : game)).sort((a, b) => a.title.localeCompare(b.title))
}

/**
 * A game's art. Covers: SteamGridDB's (or one picked by hand), then ES-DE's scraped box art, then
 * the libretro thumbnails'. The hero (Spotlight, Shelf): SteamGridDB's, then ES-DE's fanart.
 */
async function art(game: EmulatedGame): Promise<Played['art'] & { hero?: string; box?: string }> {
  const cached = await cachedArt(game.artKey)
  const local = game.localWide && existsSync(game.localWide) ? game.localWide : undefined
  const esde = await gameMedia(game, ['covers', 'fanart']).catch(() => ({}) as Awaited<ReturnType<typeof gameMedia>>)
  const portrait = cached.portrait && cached.portraitFrom !== 'libretro' ? cached.portrait : (esde.covers ?? cached.portrait)
  return { portrait, wide: cached.wide ?? local, hero: cached.hero ?? esde.fanart, box: esde.covers }
}

/** Whether ES-DE already has a cover for it (then the libretro thumbnails aren't asked). */
const esdeCover = async (game: EmulatedGame): Promise<boolean> => !!(await gameMedia(game, ['covers']).catch(() => ({}) as { covers?: string })).covers

/** `played`: seconds pistonTV has timed it running. */
export async function emulatedItem(game: EmulatedGame, lastPlayed?: number, favorite = false, played?: number): Promise<RecentItem> {
  const { portrait, wide, hero, box } = await art(game)
  return {
    id: game.id,
    title: game.title,
    platform: game.platform,
    favorite,
    lastPlayed: lastPlayed ? isoDate(lastPlayed) : undefined,
    playtime: minutes(played),
    cover: portrait && artUrl(portrait),
    wide: wide && artUrl(wide),
    hero: hero && artUrl(hero),
    box: box && artUrl(box)
  }
}

/** A tab: favourites and recently played (when there are any), then every game A–Z. */
export async function emulatedTab(games: EmulatedGame[], layout: SteamLayout, recentsLayout: SteamLayout): Promise<LibraryTab> {
  // No games at all: no sections, so the tab shows its own "nothing found" message.
  if (!games.length) return { layout, recentsLayout, rows: [] }
  const history = await readHistory()
  const favorites = await readFavorites()
  const playtime = await readPlaytime()
  // For the left bar's Genres, Years and sort: what ES-DE knows of each, and when its file arrived.
  const facts = await gameFacts(games[0].platform, games)
  const items = await Promise.all(
    games.map(async (game) => ({
      ...(await emulatedItem(game, history[game.id], favorites.includes(game.id), playtime[game.id])),
      ...facts.get(game.id),
      added: game.path ? await stat(game.path).then((info) => info.mtimeMs, () => undefined) : undefined
    }))
  )
  const byId = new Map(items.map((item) => [item.id, item]))
  const favorite = favorites.map((id) => byId.get(id)).filter((item) => item !== undefined)
  const recent = items.filter((item) => history[item.id]).sort((a, b) => history[b.id] - history[a.id])
  const rows = []
  if (favorite.length) rows.push({ id: 'favorites', name: 'Favorites', items: favorite, notInstalled: 0 })
  if (recent.length) rows.push({ id: 'recent', name: 'Recently played', items: recent, notInstalled: 0 })
  rows.push({ id: 'all', name: 'All games', items, notInstalled: 0, hint: 'Y to favourite' })
  return { layout, recentsLayout, rows }
}

/** Games steamtv has launched, for Recents. */
export async function playedEmulated(games: EmulatedGame[]): Promise<Played[]> {
  const history = await readHistory()
  const playtime = await readPlaytime()
  return Promise.all(
    games
      .filter((game) => history[game.id])
      .map(async (game) => ({
        id: game.id,
        title: game.title,
        platform: game.platform,
        lastPlayed: history[game.id],
        playtime: minutes(playtime[game.id]),
        art: await art(game)
      }))
  )
}

const filling = new Set<string>()

/** The indicator's name for a fill ("SNES"; the apps' fill is "App tiles"). */
function artLabel(name: string): string {
  if (name === 'services') return 'App tiles'
  return TAB_LIST.find((t) => t.id === name)?.label ?? name
}

/** Games already looked for in the libretro thumbnails this run, found or not. */
const libretroTried = new Set<string>()

/** Whether fillFromLibretro would look: a console it covers, not tried this run, no cover yet. */
async function libretroPending(game: EmulatedGame): Promise<boolean> {
  return (
    hasLibretroThumbnails(game.platform) &&
    !libretroTried.has(game.artKey) &&
    !(await esdeCover(game)) &&
    (await libretroAvailable(game.platform)) &&
    !(await cachedArt(game.artKey)).portrait &&
    !(await libretroMissed(game.artKey))
  )
}

async function fillFromLibretro(game: EmulatedGame): Promise<boolean> {
  if (!hasLibretroThumbnails(game.platform)) return false
  if (libretroTried.has(game.artKey)) return false
  libretroTried.add(game.artKey)
  if (await esdeCover(game)) return false
  if ((await cachedArt(game.artKey)).portrait) return false
  if (await libretroMissed(game.artKey)) return false
  if (!(await libretroAvailable(game.platform))) return false
  const cover = await libretroCover(game)
  if (!cover) {
    await noteLibretroMiss(game)
    return false
  }
  // Loaded here, not at the top: it needs Electron, which the tests run without.
  const { webCover } = await import('./webImages')
  await savePortrait(game.artKey, await webCover(cover.url), cover.url, false, 'libretro')
  return true
}

/**
 * Downloads missing art in the background, a few games at a time, calling
 * `onUpdate` after each batch that saved something new. SteamGridDB first (with a
 * key); a game still without a cover then tries the libretro thumbnails. One run per `name`.
 */
export function fillEmulatedArt(name: string, key: string | undefined, load: () => Promise<EmulatedGame[]>, onUpdate: () => void): void {
  if (filling.has(name)) return
  filling.add(name)
  const report = (game: EmulatedGame) => (err: Error): boolean => {
    console.error(`steamtv: art for ${game.title}:`, err.message)
    return false
  }
  let job: ReturnType<typeof startArtJob> | null = null
  ;(async () => {
    const all = await load()
    // Only the games with something to get: the rest are cached (and the indicator stays down).
    const games: EmulatedGame[] = []
    for (const game of all) if ((key && (await artPending(game.artKey, game.artKinds))) || (await libretroPending(game))) games.push(game)
    job = startArtJob(`art:${name}`, artLabel(name), games.length)
    for (let i = 0; i < games.length; i += 4) {
      const results = await Promise.all(
        games.slice(i, i + 4).map(async (game) => {
          const fromGrid = key ? await fetchArt(key, game.artKey, game.artTitle ?? game.title, game.artKinds).catch(report(game)) : false
          const fromLibretro = await fillFromLibretro(game).catch(report(game))
          job?.tick()
          return fromGrid || fromLibretro
        })
      )
      if (results.some(Boolean)) onUpdate()
    }
  })().finally(() => {
    job?.end()
    filling.delete(name)
  })
}
