import { scanDiscImages, type DiscGame } from './discs'

export type NeoGeoCdGame = DiscGame

/**
 * Neo Geo CD games for NeoCD: Redump dumps as .chd or .cue (with their track files), each usually in a folder of
 * its own.
 */
export function scanNeoGeoCd(root: string, titles: Record<string, string> = {}): Promise<NeoGeoCdGame[]> {
  return scanDiscImages(root, { platform: 'neogeocd', images: /\.(chd|cue)$/i, playlists: true, titles })
}
