import { scanDiscImages, type DiscGame } from './discs'

export type Atari7800Game = DiscGame

/** Atari 7800 games for ProSystem: No-Intro cartridge dumps (.a78, headerless .bin), loose or zipped. */
export function scanAtari7800(root: string, titles: Record<string, string> = {}): Promise<Atari7800Game[]> {
  return scanDiscImages(root, { platform: 'atari7800', images: /\.(a78|bin|zip|7z)$/i, playlists: false, titles })
}
