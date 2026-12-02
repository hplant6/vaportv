import { scanDiscImages, type DiscGame } from './discs'

export type GbaGame = DiscGame

/** Game Boy Advance games for mGBA: No-Intro cartridge dumps (.gba), loose or zipped, a file per game. */
export function scanGba(root: string, titles: Record<string, string> = {}): Promise<GbaGame[]> {
  return scanDiscImages(root, { platform: 'gba', images: /\.(gba|agb|zip|7z)$/i, playlists: false, titles })
}
