import { scanDiscImages, type DiscGame } from './discs'

export type GameGearGame = DiscGame

/** Game Gear games for Genesis Plus GX: No-Intro cartridge dumps (.gg), loose or zipped. */
export function scanGameGear(root: string, titles: Record<string, string> = {}): Promise<GameGearGame[]> {
  return scanDiscImages(root, { platform: 'gamegear', images: /\.(gg|zip|7z)$/i, playlists: false, titles })
}
