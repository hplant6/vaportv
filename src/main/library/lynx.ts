import { scanDiscImages, type DiscGame } from './discs'

export type LynxGame = DiscGame

/** Atari Lynx games for Handy: No-Intro cartridge dumps (.lnx; headerless .lyx and .o homebrew), loose or zipped. */
export function scanLynx(root: string, titles: Record<string, string> = {}): Promise<LynxGame[]> {
  return scanDiscImages(root, { platform: 'lynx', images: /\.(lnx|lyx|o|zip|7z)$/i, playlists: false, titles })
}
