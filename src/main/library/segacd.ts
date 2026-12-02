import { scanDiscImages, type DiscGame } from './discs'

export type SegaCdGame = DiscGame

/**
 * Sega CD games for Genesis Plus GX: Redump dumps as .chd, .cue (with their track files) or .iso.
 * Multi-disc games (Night Trap, Sewer Shark's sequels...) sit in a folder of their own.
 */
export function scanSegaCd(root: string, titles: Record<string, string> = {}): Promise<SegaCdGame[]> {
  return scanDiscImages(root, { platform: 'segacd', images: /\.(chd|cue|iso)$/i, playlists: true, titles })
}
