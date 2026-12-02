import { scanDiscImages, type DiscGame } from './discs'

export type NdsGame = DiscGame

/** Nintendo DS games for melonDS: No-Intro cartridge dumps (.nds; DSi-enhanced .dsi), loose or zipped. */
export function scanNds(root: string, titles: Record<string, string> = {}): Promise<NdsGame[]> {
  return scanDiscImages(root, { platform: 'nds', images: /\.(nds|dsi|zip|7z)$/i, playlists: false, titles })
}
