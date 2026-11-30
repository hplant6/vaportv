import type { MediaItem } from './types'

// How a film or show reads to Claude in a library list, beside a game's "Title (platform)": the
// same in voice search (the renderer's list) and Keep it fresh (the main process's).

/** "Elf (film, 2003)", "The Office (show, 2005)". */
export function mediaLine(m: Pick<MediaItem, 'title' | 'kind' | 'subtitle' | 'released'>): string {
  const year = m.kind === 'movie' ? /\b(19|20)\d\d\b/.exec(m.subtitle)?.[0] : m.released?.slice(0, 4)
  return `${m.title} (${m.kind === 'series' ? 'show' : 'film'}${year ? `, ${year}` : ''})`
}
