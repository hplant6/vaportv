import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { Readable } from 'node:stream'
import { app } from 'electron'
import { loadConfig, saveConfig } from '../config'
import type { LocalVideoFolder, MediaItem, MediaLibrary, MediaLists, MediaPage, MediaPlayback, MediaShow, MediaSort } from '../../shared/types'
import { flatpakInstalled } from '../library/emulators'
import { MPV, type ExternalPlay } from './externalPlayer'
import { isExtra, parseVideoPath, VIDEO_EXTENSIONS, type LocalVideoName } from './localVideoNames'

// Videos of your own, from folders on this TV (~/Videos, always, and any added in the Video tab's
// Customize → Sources): the Video tab's other source beside the media servers. Each folder is a
// library; its files are films, or episodes gathered into shows (localVideoNames.ts). What's been
// watched and how far is kept here (local-videos.json), and a still is taken from each file that
// has no picture beside it (ffmpeg if there is one, else mpv), in the background.
//
// The page reaches files and pictures through steamtv-media://local/<video|image>/<id>: only ones
// the scan found, never a path the page names.

export const LOCAL = 'local'
const BASE = `steamtv-media://${LOCAL}`

const SCAN_MS = 60_000
const MAX_DEPTH = 10
const MAX_ENTRIES = 60_000
/** Watched once this far through (the credits needn't be sat through). */
const WATCHED_AT = 0.92
/** Part-way through once past this (seconds): a few seconds in is only a look. */
const STARTED_AT = 30

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp']

/** A folder's name as a library's: its first letter capitalised ("videos" → "Videos"). */
const named = (path: string): string => {
  const name = basename(path) || path
  return name.charAt(0).toUpperCase() + name.slice(1)
}
const hash = (text: string, length = 16): string => createHash('sha1').update(text).digest('hex').slice(0, length)
const homeVideos = (): string => app.getPath('videos')
const statePath = (): string => join(app.getPath('home'), '.config', 'steamtv', 'local-videos.json')
const stillsDir = (): string => join(app.getPath('home'), '.cache', 'steamtv', 'video-stills')

interface LocalFile {
  id: string
  path: string
  root: string
  size: number
  added: number
  name: LocalVideoName
  poster?: string
  still?: string
  showId?: string
}

interface LocalShow {
  id: string
  root: string
  title: string
  year?: number
  poster?: string
  still?: string
  episodes: LocalFile[]
}

interface Scan {
  at: number
  roots: { path: string; present: boolean }[]
  files: LocalFile[]
  byId: Map<string, LocalFile>
  shows: Map<string, LocalShow>
  /** Pictures the page may load, by their id. */
  images: Map<string, string>
}

interface Watch {
  /** Seconds in, and how long it is. */
  at?: number
  length?: number
  watched?: boolean
  /** When last played (ISO). */
  played?: string
}

interface State {
  files: Record<string, Watch>
  favorites: string[]
}

// ---------------------------------------------------------------- folders

/** The folders read: ~/Videos first, then those added. */
async function rootPaths(): Promise<string[]> {
  const added = (await loadConfig()).videoFolders ?? []
  return [...new Set([homeVideos(), ...added])]
}

export async function folders(): Promise<LocalVideoFolder[]> {
  const scan = await scanned()
  const builtIn = homeVideos()
  return scan.roots.map(({ path, present }) => {
    const mine = scan.files.filter((f) => f.root === path)
    const shows = new Set(mine.flatMap((f) => (f.showId ? [f.showId] : [])))
    return {
      path,
      name: path === builtIn ? 'Videos on this TV' : named(path),
      builtIn: path === builtIn,
      present,
      movies: mine.filter((f) => f.name.kind === 'movie').length,
      shows: shows.size,
      episodes: mine.filter((f) => f.name.kind === 'episode').length
    }
  })
}

export async function addFolder(path: string): Promise<LocalVideoFolder[]> {
  const info = await stat(path)
  if (!info.isDirectory()) throw new Error('That isn’t a folder')
  const config = await loadConfig()
  const added = config.videoFolders ?? []
  if (path !== homeVideos() && !added.includes(path)) await saveConfig({ videoFolders: [...added, path] })
  scanning = null
  return folders()
}

export async function removeFolder(path: string): Promise<LocalVideoFolder[]> {
  const config = await loadConfig()
  await saveConfig({ videoFolders: (config.videoFolders ?? []).filter((p) => p !== path) })
  scanning = null
  return folders()
}

/** Any video in any folder: the Video tab shows for these as well as for a media server. */
export async function hasVideos(): Promise<boolean> {
  return (await scanned()).files.length > 0
}

// ---------------------------------------------------------------- scanning

let scanning: Promise<Scan> | null = null

/** The last scan, or a new one when it's a minute old (or `fresh`). */
export function scanned(fresh = false): Promise<Scan> {
  if (!scanning || fresh) {
    const next = scan()
    scanning = next
    next.catch(() => {
      if (scanning === next) scanning = null
    })
    return next
  }
  const current = scanning
  // Stale: one new scan, shared by everyone asking meanwhile.
  return current.then((got) => (Date.now() - got.at < SCAN_MS ? got : scanning === current ? scanned(true) : scanned()))
}

async function walk(root: string, found: { path: string; size: number; mtime: number }[], images: Map<string, string[]>): Promise<void> {
  let entries = 0
  const visit = async (dir: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH || entries > MAX_ENTRIES) return
    const list = await readdir(dir, { withFileTypes: true }).catch(() => [])
    entries += list.length
    const pictures: string[] = []
    for (const entry of list) {
      if (entry.name.startsWith('.')) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) await visit(full, depth + 1)
      else if (entry.isFile() || entry.isSymbolicLink()) {
        const ext = extname(entry.name).toLowerCase()
        if (IMAGE_EXTENSIONS.includes(ext)) pictures.push(entry.name)
        else if (VIDEO_EXTENSIONS.has(ext)) {
          const info = await stat(full).catch(() => null)
          if (info?.isFile()) found.push({ path: full, size: info.size, mtime: info.mtimeMs })
        }
      }
    }
    if (pictures.length) images.set(dir, pictures)
  }
  await visit(root, 0)
}

/** The first of `names` (any picture extension) among a folder's pictures, as a full path. */
function picture(dir: string, pictures: Map<string, string[]>, names: string[]): string | undefined {
  const here = pictures.get(dir)
  if (!here) return undefined
  const lower = new Map(here.map((p) => [p.toLowerCase(), p]))
  for (const name of names)
    for (const ext of IMAGE_EXTENSIONS) {
      const got = lower.get(`${name.toLowerCase()}${ext}`)
      if (got) return join(dir, got)
    }
  return undefined
}

const stemOf = (path: string): string => basename(path).replace(/\.[^.]+$/, '')

async function scan(): Promise<Scan> {
  const roots = await rootPaths()
  const result: Scan = { at: Date.now(), roots: [], files: [], byId: new Map(), shows: new Map(), images: new Map() }
  const made = new Set(await readdir(stillsDir()).catch(() => [] as string[]))
  const image = (path: string | undefined): string | undefined => {
    if (!path) return undefined
    const id = hash(path)
    result.images.set(id, path)
    return `${BASE}/image/${id}`
  }
  for (const root of roots) {
    const present = await stat(root).then((s) => s.isDirectory(), () => false)
    result.roots.push({ path: root, present })
    if (!present) continue
    const found: { path: string; size: number; mtime: number }[] = []
    const pictures = new Map<string, string[]>()
    await walk(root, found, pictures)
    const rel = (path: string): string => relative(root, path).split(sep).join('/')
    const videos = found.filter((f) => !isExtra(rel(f.path)))
    // How many videos each folder holds (samples and extras aside): a folder's poster.jpg is a film's only when it's alone there.
    const perDir = new Map<string, number>()
    for (const f of videos) perDir.set(dirname(f.path), (perDir.get(dirname(f.path)) ?? 0) + 1)
    for (const f of videos) {
      const name = parseVideoPath(rel(f.path))
      const dir = dirname(f.path)
      const stem = stemOf(f.path)
      const alone = perDir.get(dir) === 1
      const id = hash(f.path)
      const generated = made.has(`${id}.jpg`) ? join(stillsDir(), `${id}.jpg`) : undefined
      const file: LocalFile = {
        id,
        path: f.path,
        root,
        size: f.size,
        added: f.mtime,
        name,
        poster: image(picture(dir, pictures, [`${stem}-poster`, stem, ...(alone && name.kind === 'movie' ? ['poster', 'folder', 'cover'] : [])])),
        still: image(picture(dir, pictures, [`${stem}-thumb`, `${stem}-fanart`, ...(alone && name.kind === 'movie' ? ['fanart', 'backdrop', 'landscape'] : [])]) ?? generated)
      }
      if (name.kind === 'episode') {
        const showId = `show-${hash(`${root}\n${name.show.toLowerCase()}`, 14)}`
        file.showId = showId
        let show = result.shows.get(showId)
        if (!show) {
          // The show's folder: above a season folder, or the episode's own (when it's not the root).
          const seasonDir = /^(season|series|staffel|saison|temporada)[\s._-]*\d+$|^s\d+$/i.test(basename(dir))
          const showDir = seasonDir ? dirname(dir) : dir
          const own = showDir !== root && showDir.startsWith(root)
          show = {
            id: showId,
            root,
            title: name.show,
            year: name.year,
            poster: own ? image(picture(showDir, pictures, ['poster', 'folder', 'cover', 'show'])) : undefined,
            still: own ? image(picture(showDir, pictures, ['fanart', 'backdrop', 'landscape'])) : undefined,
            episodes: []
          }
          result.shows.set(showId, show)
        }
        show.episodes.push(file)
      }
      result.files.push(file)
      result.byId.set(id, file)
    }
  }
  const order = (f: LocalFile): [number, number, string] => (f.name.kind === 'episode' ? [f.name.season, f.name.episode, f.path] : [0, 0, f.path])
  for (const show of result.shows.values())
    show.episodes.sort((a, b) => {
      const [x, y] = [order(a), order(b)]
      return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], undefined, { numeric: true })
    })
  void makeStills(result)
  return result
}

// ---------------------------------------------------------------- stills

let stillsRunning = false
let ffmpegFound: Promise<boolean> | null = null

const hasFfmpeg = (): Promise<boolean> =>
  (ffmpegFound ??= new Promise((resolve) => execFile('ffmpeg', ['-version'], { timeout: 5000 }, (err) => resolve(!err))))

function run(command: string, args: string[], ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore' })
    const timer = setTimeout(() => child.kill('SIGKILL'), ms)
    child.on('error', reject)
    child.on('exit', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))
    })
  })
}

/** A frame a tenth of the way in, 640 wide, as <id>.jpg. */
async function makeStill(file: LocalFile, length: number | undefined): Promise<boolean> {
  await mkdir(stillsDir(), { recursive: true })
  const out = join(stillsDir(), `${file.id}.jpg`)
  if (await hasFfmpeg()) {
    for (const at of [length ? Math.floor(length * 0.1) : 90, 1]) {
      const ok = await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', file.path, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', out], 30_000).then(
        () => stat(out).then((s) => s.size > 0, () => false),
        () => false
      )
      if (ok) return true
    }
    return false
  }
  if (!flatpakInstalled(MPV)) return false
  const tmp = await mkdtemp(join(stillsDir(), 'grab-'))
  try {
    await run(
      'flatpak',
      ['run', '--die-with-parent', `--filesystem=${dirname(file.path)}:ro`, `--filesystem=${tmp}`, MPV, '--no-config', '--really-quiet', '--no-audio', '--hwdec=no', '--vo=image', '--vo-image-format=jpg', `--vo-image-outdir=${tmp}`, '--start=10%', '--frames=1', '--vf=scale=640:-2', file.path],
      45_000
    )
    const [grabbed] = await readdir(tmp)
    if (!grabbed) return false
    await rename(join(tmp, grabbed), out)
    return true
  } catch {
    return false
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

/** Stills for the files with no picture, one at a time; the next scan shows them. */
async function makeStills(scan: Scan): Promise<void> {
  if (stillsRunning) return
  stillsRunning = true
  try {
    const state = await loadState()
    const tried = new Set<string>()
    for (const file of scan.files) {
      if (file.still || tried.has(file.id)) continue
      tried.add(file.id)
      if (!(await makeStill(file, state.files[file.id]?.length))) {
        // No way to make them (neither ffmpeg nor mpv): the cards keep their empty style.
        if (!(await hasFfmpeg()) && !flatpakInstalled(MPV)) return
      }
    }
  } finally {
    stillsRunning = false
  }
}

// ---------------------------------------------------------------- watched, favorites

let stateCache: State | null = null
let saving: Promise<void> = Promise.resolve()

async function loadState(): Promise<State> {
  if (stateCache) return stateCache
  const read = await readFile(statePath(), 'utf8').then((text) => JSON.parse(text) as Partial<State>, () => ({}) as Partial<State>)
  stateCache = { files: read.files ?? {}, favorites: read.favorites ?? [] }
  return stateCache
}

function saveState(state: State): Promise<void> {
  stateCache = state
  saving = saving.then(async () => {
    await mkdir(dirname(statePath()), { recursive: true })
    const tmp = `${statePath()}.tmp`
    await writeFile(tmp, JSON.stringify(state))
    await rename(tmp, statePath())
  }).catch((err) => console.error('steamtv: local videos: could not save:', err))
  return saving
}

// ---------------------------------------------------------------- cards

const iso = (ms: number): string => new Date(ms).toISOString()

function fileItem(file: LocalFile, scan: Scan, state: State): MediaItem {
  const watch = state.files[file.id] ?? {}
  const progress = watch.length && watch.at && !watch.watched ? Math.min(1, watch.at / watch.length) : 0
  const remaining = watch.length && watch.at && !watch.watched ? Math.max(1, Math.round((watch.length - watch.at) / 60)) : undefined
  const common = {
    source: LOCAL,
    id: file.id,
    progress,
    remainingMinutes: remaining,
    lastPlayed: watch.played,
    watched: !!watch.watched,
    added: iso(file.added),
    favorite: state.favorites.includes(file.id),
    runtimeMinutes: watch.length ? Math.round(watch.length / 60) : undefined
  }
  if (file.name.kind === 'movie')
    return { ...common, kind: 'movie', title: file.name.title, subtitle: file.name.year ? String(file.name.year) : '', cover: file.poster, wide: file.still, released: file.name.year ? `${file.name.year}-01-01` : undefined }
  const show = file.showId ? scan.shows.get(file.showId) : undefined
  const { season, episode, episodeTitle } = file.name
  const number = episode ? `S${season} · E${episode}` : `S${season}`
  return {
    ...common,
    kind: 'episode',
    title: file.name.show,
    subtitle: episodeTitle ? `${number} · ${episodeTitle}` : number,
    cover: show?.poster ?? file.poster,
    wide: file.still ?? show?.still,
    episodeName: episodeTitle ?? (episode ? `Episode ${episode}` : stemOf(file.path)),
    episodeNumber: episode || undefined,
    seasonId: `${file.showId}:${season}`
  }
}

function showItem(show: LocalShow, state: State): MediaItem {
  const unwatched = show.episodes.filter((e) => !state.files[e.id]?.watched).length
  const played = show.episodes.map((e) => state.files[e.id]?.played ?? '').sort().at(-1) || undefined
  return {
    source: LOCAL,
    id: show.id,
    kind: 'series',
    title: show.title,
    subtitle: show.year ? String(show.year) : `${show.episodes.length} episode${show.episodes.length === 1 ? '' : 's'}`,
    cover: show.poster,
    wide: show.still ?? show.episodes.find((e) => e.still)?.still,
    progress: 0,
    watched: unwatched === 0,
    unwatched,
    lastPlayed: played,
    added: iso(Math.max(...show.episodes.map((e) => e.added))),
    released: show.year ? `${show.year}-01-01` : undefined,
    favorite: state.favorites.includes(show.id)
  }
}

/** A library's titles: its films and its shows (not their episodes). */
function titlesIn(scan: Scan, state: State, root?: string): MediaItem[] {
  const films = scan.files.filter((f) => f.name.kind === 'movie' && (!root || f.root === root)).map((f) => fileItem(f, scan, state))
  const shows = [...scan.shows.values()].filter((s) => !root || s.root === root).map((s) => showItem(s, state))
  return [...films, ...shows]
}

const byName = (a: MediaItem, b: MediaItem): number => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true })
const newest =
  (key: 'added' | 'released' | 'lastPlayed') =>
  (a: MediaItem, b: MediaItem): number =>
    (b[key] ?? '').localeCompare(a[key] ?? '') || byName(a, b)
const SORTS: Record<MediaSort, (a: MediaItem, b: MediaItem) => number> = {
  name: byName,
  added: newest('added'),
  released: newest('released'),
  played: newest('lastPlayed'),
  rating: byName
}

/** The next episode to watch: after the last one watched, the first not watched. */
function nextEpisode(show: LocalShow, state: State): LocalFile | undefined {
  let last = -1
  show.episodes.forEach((e, i) => {
    if (state.files[e.id]?.watched) last = i
  })
  return show.episodes.slice(last + 1).find((e) => !state.files[e.id]?.watched) ?? show.episodes.find((e) => !state.files[e.id]?.watched)
}

// ---------------------------------------------------------------- what servers.ts asks

export async function libraries(): Promise<MediaLibrary[]> {
  const scan = await scanned()
  const present = scan.roots.filter((r) => r.present && scan.files.some((f) => f.root === r.path))
  const names = present.map((r) => (r.path === homeVideos() ? 'Videos' : named(r.path)))
  return present.map((r, i) => ({
    source: LOCAL,
    id: hash(r.path, 12),
    // Two folders of the same name: the one above each says which.
    name: names.filter((n) => n === names[i]).length > 1 ? `${names[i]} · ${basename(dirname(r.path))}` : names[i],
    type: 'mixed'
  }))
}

export async function lists(): Promise<MediaLists> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  const continueWatching = scan.files
    .filter((f) => {
      const w = state.files[f.id]
      return w && !w.watched && (w.at ?? 0) > STARTED_AT
    })
    .map((f) => fileItem(f, scan, state))
    .sort(newest('lastPlayed'))
  const going = new Set(continueWatching.map((i) => i.id))
  const nextUp = [...scan.shows.values()]
    .filter((s) => s.episodes.some((e) => state.files[e.id]?.watched))
    .map((s) => ({ show: s, next: nextEpisode(s, state) }))
    .filter((x): x is { show: LocalShow; next: LocalFile } => !!x.next && !going.has(x.next.id))
    .map((x) => fileItem(x.next, scan, state))
    .sort(newest('lastPlayed'))
  const titles = titlesIn(scan, state)
  return {
    continueWatching,
    nextUp,
    recentlyAdded: [...titles].sort(newest('added')).slice(0, 40),
    favorites: titles.filter((t) => t.favorite)
  }
}

export async function libraryPage(libraryId: string, sort: MediaSort, unwatched: boolean, start: number, limit: number): Promise<MediaPage> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  const root = scan.roots.find((r) => hash(r.path, 12) === libraryId)?.path
  if (!root) return { items: [], total: 0 }
  const items = titlesIn(scan, state, root)
    .filter((i) => !unwatched || !i.watched)
    .sort(SORTS[sort])
  return { items: items.slice(start, start + limit), total: items.length }
}

export async function show(seriesId: string): Promise<MediaShow> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  const found = scan.shows.get(seriesId)
  if (!found) throw new Error('That show isn’t in your folders any more')
  const seasons = [...new Set(found.episodes.map((e) => (e.name.kind === 'episode' ? e.name.season : 0)))].sort((a, b) => a - b)
  const next = nextEpisode(found, state)
  return {
    source: LOCAL,
    id: found.id,
    title: found.title,
    years: found.year ? String(found.year) : undefined,
    backdrop: found.still ?? found.episodes.find((e) => e.still)?.still,
    seasons: seasons.map((n) => ({
      id: `${found.id}:${n}`,
      name: n === 0 ? 'Specials' : `Season ${n}`,
      unwatched: found.episodes.filter((e) => e.name.kind === 'episode' && e.name.season === n && !state.files[e.id]?.watched).length
    })),
    next: next && fileItem(next, scan, state)
  }
}

export async function episodes(seriesId: string, seasonId: string): Promise<MediaItem[]> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  const season = Number(seasonId.split(':').at(-1))
  return (scan.shows.get(seriesId)?.episodes ?? []).filter((e) => e.name.kind === 'episode' && e.name.season === season).map((e) => fileItem(e, scan, state))
}

export async function byIds(ids: string[]): Promise<MediaItem[]> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  return ids.flatMap((id) => {
    const file = scan.byId.get(id)
    if (file) return [fileItem(file, scan, state)]
    const found = scan.shows.get(id)
    return found ? [showItem(found, state)] : []
  })
}

export async function details(id: string): Promise<MediaItem> {
  const [item] = await byIds([id])
  if (!item) throw new Error('That video isn’t in your folders any more')
  return item
}

export async function setFavorite(id: string, on: boolean): Promise<boolean> {
  const state = await loadState()
  const others = state.favorites.filter((f) => f !== id)
  await saveState({ ...state, favorites: on ? [...others, id] : others })
  return on
}

export async function setWatched(id: string, on: boolean): Promise<void> {
  const [scan, state] = await Promise.all([scanned(), loadState()])
  const targets = scan.shows.get(id)?.episodes.map((e) => e.id) ?? [id]
  const files = { ...state.files }
  for (const target of targets) files[target] = { ...files[target], watched: on, at: 0, ...(on ? { played: new Date().toISOString() } : {}) }
  await saveState({ ...state, files })
}

async function fileFor(id: string): Promise<LocalFile> {
  const file = (await scanned()).byId.get(id)
  if (!file) throw new Error('That video isn’t in your folders any more')
  return file
}

/** Where to start: where it was left, unless that was the end. */
async function startOf(id: string): Promise<{ at: number; length?: number }> {
  const watch = (await loadState()).files[id] ?? {}
  return { at: !watch.watched && (watch.at ?? 0) > STARTED_AT ? watch.at! : 0, length: watch.length }
}

/** For mpv. */
export async function externalPlay(id: string, fromStart: boolean): Promise<ExternalPlay> {
  const [scan, file] = await Promise.all([scanned(), fileFor(id)])
  const item = fileItem(file, scan, await loadState())
  const start = await startOf(id)
  return {
    title: item.kind === 'episode' ? `${item.title} · ${item.subtitle}` : item.title,
    subtitle: item.subtitle,
    url: file.path,
    startSeconds: fromStart ? 0 : start.at,
    durationSeconds: start.length,
    audioStreams: [],
    subtitleStreams: [],
    readable: dirname(file.path)
  }
}

/** For the page's own player (when mpv can't run). */
export async function playback(id: string): Promise<MediaPlayback> {
  const [scan, file] = await Promise.all([scanned(), fileFor(id)])
  const item = fileItem(file, scan, await loadState())
  const start = await startOf(id)
  return {
    source: LOCAL,
    itemId: id,
    mediaSourceId: id,
    playSessionId: '',
    method: 'DirectPlay',
    url: `${BASE}/video/${id}`,
    hls: false,
    title: item.title,
    subtitle: item.subtitle,
    backdrop: item.wide,
    startSeconds: start.at,
    durationSeconds: start.length,
    audioTracks: [],
    subtitleTracks: [],
    subtitleIndex: -1
  }
}

/** How far in: kept as it plays; most of the way through when it stops counts as watched. */
export async function report(id: string, event: 'start' | 'progress' | 'stop', seconds: number, length?: number): Promise<void> {
  const state = await loadState()
  const was = state.files[id] ?? {}
  const total = length ?? was.length
  const done = event === 'stop' && !!total && seconds / total >= WATCHED_AT
  const watch: Watch = { ...was, length: total, played: new Date().toISOString(), at: done ? 0 : seconds, ...(done ? { watched: true } : {}) }
  await saveState({ ...state, files: { ...state.files, [id]: watch } })
}

/** The length, once mpv says it (a frame grab a tenth of the way in can use it too). */
export async function setLength(id: string, seconds: number): Promise<void> {
  const state = await loadState()
  if (state.files[id]?.length === seconds) return
  await saveState({ ...state, files: { ...state.files, [id]: { ...state.files[id], length: seconds } } })
}

// ---------------------------------------------------------------- serving

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.ogv': 'video/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

/** steamtv-media://local/video/<id> (byte ranges, so it can seek) and /image/<id>. */
export async function serve(url: URL, range: string | null): Promise<Response> {
  const [, kind, id] = url.pathname.split('/')
  const scan = await scanned()
  const path = kind === 'video' ? scan.byId.get(id)?.path : kind === 'image' ? scan.images.get(id) : undefined
  if (!path) return new Response('not found', { status: 404 })
  const info = await stat(path).catch(() => null)
  if (!info) return new Response('not found', { status: 404 })
  const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' }
  const wanted = range && /^bytes=(\d*)-(\d*)$/.exec(range)
  if (wanted && (wanted[1] || wanted[2])) {
    const start = wanted[1] ? Number(wanted[1]) : Math.max(0, info.size - Number(wanted[2]))
    const end = wanted[1] && wanted[2] ? Math.min(Number(wanted[2]), info.size - 1) : info.size - 1
    if (start >= info.size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } })
    const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream
    return new Response(body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': String(end - start + 1) } })
  }
  const body = Readable.toWeb(createReadStream(path)) as ReadableStream
  return new Response(body, { status: 200, headers: { ...headers, 'Content-Length': String(info.size) } })
}
