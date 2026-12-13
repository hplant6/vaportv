import { scanDiscImages, type DiscGame } from './discs'

export type PcfxGame = DiscGame

/**
 * PC-FX games for Beetle PC-FX: .chd, .cue or CloneCD (.ccd) dumps, each usually in a folder of its own. A bare
 * .img with no .ccd beside it isn't listed: the core can't open one.
 */
export function scanPcfx(root: string, titles: Record<string, string> = {}): Promise<PcfxGame[]> {
  return scanDiscImages(root, { platform: 'pcfx', images: /\.(chd|cue|ccd)$/i, playlists: true, titles })
}
