// What a video file in a folder of your own is, from its name and the folders it's in: a film
// ("Heat (1995).mkv", "Heat.1995.1080p.BluRay.x264.mkv") or an episode of a show
// ("The Office S02E05.mkv", "the.office.2x05.mkv", "The Office/Season 2/05 - Halloween.mkv").
// No lookups: a folder of videos with no media server shows tidy names straight away.

export const VIDEO_EXTENSIONS = new Set(['.mkv', '.mp4', '.m4v', '.avi', '.mov', '.webm', '.wmv', '.mpg', '.mpeg', '.ts', '.m2ts', '.flv', '.ogv', '.3gp'])

export type LocalVideoName =
  | { kind: 'movie'; title: string; year?: number }
  | { kind: 'episode'; show: string; season: number; episode: number; episodeTitle?: string; year?: number }

/** Where a name stops being its title: the release's tags (quality, source, codec…). */
const TAGS =
  /\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|hdr10?|dv|bluray|blu-ray|bdrip|brrip|remux|web-?dl|webrip|web|hdtv|dvdrip|dvd|xvid|divx|x264|x265|h\.?264|h\.?265|hevc|avc|aac|ac3|dts|ddp?5\.1|atmos|10bit|proper|repack|extended|unrated|remastered|imax|multi|subbed|dubbed)\b/i

const SEASON_FOLDER = /^(?:season|series|staffel|saison|temporada)[\s._-]*(\d{1,3})$|^s(\d{1,3})$/i

/** Dots and underscores as spaces, the release group in brackets dropped, spaces tidied. */
function spaced(name: string): string {
  return name
    .replace(/\[(?!(?:19|20)\d\d\])[^\]]*\]/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/\s+-\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The title and year at the start of a name, the tags after them left off. */
export function cleanTitle(raw: string): { title: string; year?: number } {
  let name = spaced(raw)
  const tag = TAGS.exec(name)
  if (tag && tag.index > 0) name = name.slice(0, tag.index)
  // The last year in it that isn't all of it ("2001 A Space Odyssey 1968": 1968).
  const years = [...name.matchAll(/[([]?\b(19\d\d|20\d\d)\b[)\]]?/g)]
  const last = years.at(-1)
  let year: number | undefined
  if (last && last.index! > 0) {
    year = Number(last[1])
    name = name.slice(0, last.index)
  }
  const title = name.replace(/[\s([{-]+$/, '').replace(/\s+/g, ' ').trim()
  return { title: title || spaced(raw), year }
}

function stem(file: string): string {
  return file.replace(/\.[^./]+$/, '')
}

/**
 * A file's place, from its path under the folder added (`relative`, with / between folders).
 * A season folder ("Season 2") makes the files in it episodes of the show it's in.
 */
export function parseVideoPath(relative: string): LocalVideoName {
  const parts = relative.split('/').filter(Boolean)
  const file = stem(parts.at(-1) ?? '')
  const folders = parts.slice(0, -1)
  const parent = folders.at(-1)
  const seasonFolder = parent ? SEASON_FOLDER.exec(parent) : null
  // The show's own folder: the season folder's parent, or the file's own folder.
  const showFolder = seasonFolder ? folders.at(-2) : parent

  const marked = /^(.*?)[\s._-]*\bs(\d{1,3})[\s._-]*e(\d{1,4})(?:[\s._-]*e?\d{1,4})*\b(.*)$/i.exec(file) ?? /^(.*?)[\s._-]*\b(\d{1,2})x(\d{2,3})\b(.*)$/i.exec(file)
  if (marked) {
    const [, before, season, episode, after] = marked
    const named = before ? cleanTitle(before) : null
    const fromFolder = showFolder ? cleanTitle(showFolder) : null
    const show = named?.title || fromFolder?.title || 'Videos'
    const rest = cleanTitle(after.replace(/^[\s._-]+/, '')).title
    return { kind: 'episode', show, season: Number(season), episode: Number(episode), ...(rest && !TAGS.test(rest) ? { episodeTitle: rest } : {}), year: named?.year ?? fromFolder?.year }
  }

  // In a season folder without SxxEyy: the number at the start is the episode's ("05 - Halloween").
  if (seasonFolder && showFolder) {
    const numbered = /^(?:e|ep|episode)?[\s._-]*(\d{1,4})\b[\s._-]*(.*)$/i.exec(file)
    const show = cleanTitle(showFolder)
    const season = Number(seasonFolder[1] ?? seasonFolder[2])
    if (numbered) {
      const rest = cleanTitle(numbered[2]).title
      return { kind: 'episode', show: show.title, season, episode: Number(numbered[1]), ...(rest ? { episodeTitle: rest } : {}), year: show.year }
    }
    return { kind: 'episode', show: show.title, season, episode: 0, episodeTitle: cleanTitle(file).title, year: show.year }
  }

  const film = cleanTitle(file)
  // A film whose file is only tags ("1080p.mkv") or a short code: its folder names it.
  if (parent && (TAGS.exec(spaced(file))?.index === 0 || /^[a-z]{0,4}\d*$/i.test(film.title))) {
    const fromFolder = cleanTitle(parent)
    if (fromFolder.title) return { kind: 'movie', title: fromFolder.title, year: fromFolder.year ?? film.year }
  }
  return { kind: 'movie', ...film }
}

/** Files that aren't the film itself: samples, trailers and extras. */
export function isExtra(relative: string): boolean {
  const lower = relative.toLowerCase()
  if (/(^|\/)(extras|featurettes|behind the scenes|deleted scenes|interviews|scenes|shorts|trailers|samples?)\//.test(lower)) return true
  return /[\s._-](sample|trailer)$/.test(stem(lower.split('/').at(-1) ?? ''))
}
