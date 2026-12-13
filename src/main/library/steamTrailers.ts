import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { startArtJob } from '../artProgress'

// Steam games' trailers for the list view's board and TV (Henry 2026-12-13): ES-DE scrapes Steam games poorly, so
// pistonTV fetches each installed game's own from Steam's store, by its app id (no search by name), in the background.
// The store serves trailers only as streams now (HLS, 3-second fragmented-MP4 chunks, at 940×528, 854×480, 640×360):
// the 480p video stream's header and its first 36 seconds of chunks, put end to end, are a playable mp4 of their own,
// about 6 MB, its sound left out (the board's clips are muted). No ffmpeg: plain downloads, the same on the box.

/** Where the trailers are kept (served to the page through the art scheme). */
export const STEAM_TRAILERS = join(homedir(), '.local', 'share', 'steamtv', 'trailers')
const DIR = STEAM_TRAILERS
const INDEX = join(DIR, 'index.json')
/** How much of the trailer to keep. */
const SECONDS = 36
/** The stream asked for (its height), else the nearest. */
const HEIGHT = 480
/** Between games; a refusal (429) waits much longer. */
const GAP_MS = 2000
const REFUSED_MS = 5 * 60 * 1000
/** A game the store had no trailer for is asked again after this long. */
const RETRY_MS = 30 * 24 * 60 * 60 * 1000

interface Entry {
  /** When it was asked (ms). */
  at: number
  /** The trailer it got (the store's movie id), or none. */
  movie?: number
}

let index: Record<string, Entry> | null = null

async function load(): Promise<Record<string, Entry>> {
  if (!index) {
    try {
      const parsed = JSON.parse(await readFile(INDEX, 'utf8'))
      index = parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      index = {}
    }
  }
  return index!
}

async function save(): Promise<void> {
  await mkdir(DIR, { recursive: true })
  await writeFile(`${INDEX}.tmp`, JSON.stringify(index ?? {}))
  await rename(`${INDEX}.tmp`, INDEX)
}

const fileFor = (appid: string): string => join(DIR, `${appid}.mp4`)

/** A game's trailer on disk, if it has one yet. */
export function steamTrailer(appid: string): string | undefined {
  const file = fileFor(appid)
  return existsSync(file) ? file : undefined
}

interface Movie {
  id?: number
  highlight?: boolean
  hls_h264?: string
  mp4?: { '480'?: string; max?: string }
}

/** The trailer to show: the first the store calls a highlight (its main trailer), else its first. */
export function pickMovie(movies: Movie[]): Movie | undefined {
  const usable = movies.filter((m) => m.hls_h264 || m.mp4?.['480'])
  return usable.find((m) => m.highlight) ?? usable[0]
}

/** An HLS master playlist's video stream nearest `height` (by its RESOLUTION), as a URL. */
export function pickVariant(master: string, base: string, height = HEIGHT): string | undefined {
  const lines = master.split(/\r?\n/)
  let best: { uri: string; off: number } | undefined
  for (let i = 0; i < lines.length; i++) {
    const res = /^#EXT-X-STREAM-INF:.*RESOLUTION=\d+x(\d+)/.exec(lines[i])
    const uri = lines[i + 1]?.trim()
    if (!res || !uri || uri.startsWith('#')) continue
    const off = Math.abs(Number(res[1]) - height)
    if (!best || off < best.off) best = { uri, off }
  }
  return best && new URL(best.uri, base).href
}

/** A media playlist's header (its EXT-X-MAP) and the chunks making up its first `seconds`, as URLs. */
export function pickChunks(playlist: string, base: string, seconds = SECONDS): { init?: string; chunks: string[] } {
  const init = /#EXT-X-MAP:URI="([^"]+)"/.exec(playlist)?.[1]
  const chunks: string[] = []
  let total = 0
  let length = 0
  for (const line of playlist.split(/\r?\n/)) {
    const inf = /^#EXTINF:([\d.]+)/.exec(line)
    if (inf) length = Number(inf[1])
    else if (line && !line.startsWith('#')) {
      if (total >= seconds) break
      chunks.push(new URL(line.trim(), base).href)
      total += length || 3
    }
  }
  return { init: init && new URL(init, base).href, chunks }
}

async function bytes(url: string): Promise<Buffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

async function text(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.text()
}

class Refused extends Error {}

/** Fetches one game's trailer to disk: true if it got one, false if the store has none. */
async function fetchTrailer(appid: string): Promise<boolean> {
  const response = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&filters=movies`)
  if (response.status === 429) throw new Refused()
  if (!response.ok) throw new Error(`store ${response.status}`)
  const body = (await response.json().catch(() => null)) as Record<string, { success?: boolean; data?: { movies?: Movie[] } }> | null
  const movie = pickMovie(body?.[appid]?.data?.movies ?? [])
  const known = await load()
  if (!movie) {
    known[appid] = { at: Date.now() }
    return false
  }
  let video: Buffer
  if (movie.hls_h264) {
    const master = movie.hls_h264
    const variant = pickVariant(await text(master), master)
    if (!variant) throw new Error('no video stream')
    const { init, chunks } = pickChunks(await text(variant), variant)
    if (!init || !chunks.length) throw new Error('no chunks')
    const parts = [await bytes(init)]
    for (const chunk of chunks) parts.push(await bytes(chunk))
    video = Buffer.concat(parts)
  } else {
    // An older answer's own mp4 (the 480p one), whole.
    video = await bytes(movie.mp4!['480']!)
  }
  await mkdir(dirname(fileFor(appid)), { recursive: true })
  await writeFile(`${fileFor(appid)}.tmp`, video)
  await rename(`${fileFor(appid)}.tmp`, fileFor(appid))
  known[appid] = { at: Date.now(), movie: movie.id }
  return true
}

let queue: string[] = []
let running = false
let onReady: ((appid: string) => void) | null = null

/** Who hears that a game's trailer has arrived (the window: its details change). */
export function onSteamTrailer(sink: (appid: string) => void): void {
  onReady = sink
}

/** Whether a game still wants asking about (none on disk, and not asked lately). */
async function wanted(appid: string): Promise<boolean> {
  if (steamTrailer(appid)) return false
  const entry = (await load())[appid]
  return !entry || (!entry.movie && Date.now() - entry.at > RETRY_MS) || (!!entry.movie && !steamTrailer(appid))
}

/** Asks for these games' trailers, a game every few seconds (the installed ones, at the Steam tab's opening). */
export function fillSteamTrailers(appids: string[]): void {
  void (async () => {
    const want: string[] = []
    for (const appid of appids) if (!queue.includes(appid) && (await wanted(appid))) want.push(appid)
    queue.push(...want)
    run()
  })()
}

/** Turned off (Settings): the games still waiting are dropped (the one being fetched finishes). */
export function stopSteamTrailers(): void {
  queue = []
}

/** The game the cursor's on: its trailer first. */
export function wantSteamTrailer(appid: string): void {
  void (async () => {
    if (!(await wanted(appid))) return
    queue = [appid, ...queue.filter((id) => id !== appid)]
    run()
  })()
}

function run(): void {
  if (running || !queue.length) return
  running = true
  const job = startArtJob('steam-trailers', 'Steam trailers', queue.length)
  ;(async () => {
    let asked = 0
    while (queue.length) {
      const appid = queue.shift()!
      try {
        if (await fetchTrailer(appid)) onReady?.(appid)
      } catch (err) {
        if (err instanceof Refused) {
          queue.unshift(appid)
          await new Promise((resolve) => setTimeout(resolve, REFUSED_MS))
          continue
        }
        await rm(`${fileFor(appid)}.tmp`, { force: true }).catch(() => {})
        console.error(`steamtv: Steam trailer ${appid}:`, (err as Error).message)
      }
      job.tick()
      // Saved every so often, so a long first fill isn't lost.
      if (++asked % 10 === 0) await save()
      if (queue.length) {
        job.add(0)
        await new Promise((resolve) => setTimeout(resolve, GAP_MS))
      }
    }
    await save()
  })()
    .catch((err: Error) => console.error('steamtv: Steam trailers:', err.message))
    .finally(() => {
      job.end()
      running = false
      if (queue.length) run()
    })
}
