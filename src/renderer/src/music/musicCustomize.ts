// Opening the Music tab's Customize on one of its pages from elsewhere (Settings → Audio → Music
// sources): asked for before going to the tab, picked up as the tab opens.

let pending: string | null = null

/** The Music tab opens its Customize on this page when it next opens. */
export function openMusicCustomize(page: string): void {
  pending = page
}

/** The page asked for, if any (read as the tab opens; `clearMusicCustomize` once it has). */
export function askedMusicCustomize(): string | null {
  return pending
}

export function clearMusicCustomize(): void {
  pending = null
}
