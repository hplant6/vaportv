import { scanDiscImages, type DiscGame } from './discs'

export type GameBoyGame = DiscGame

/** Game Boy (gb) or Game Boy Color (gbc): each its own tab, ids and art. */
export type GameBoyModel = 'gb' | 'gbc'

/**
 * Game Boy and Game Boy Color games: No-Intro cartridge dumps (.gb, .gbc; Color games
 * that also run on the original are .gbc too), loose or zipped, a file per game.
 */
export function scanGameBoy(root: string, model: GameBoyModel, titles: Record<string, string> = {}): Promise<GameBoyGame[]> {
  return scanDiscImages(root, { platform: model, images: /\.(gb|gbc|sgb|zip|7z)$/i, playlists: false, titles })
}
