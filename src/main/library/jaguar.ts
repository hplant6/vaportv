import { scanDiscImages, type DiscGame } from './discs'

export type JaguarGame = DiscGame

/** Atari Jaguar cartridges: No-Intro dumps (.j64, .jag; homebrew .rom, .abs, .cof, .bin), loose or zipped. */
export function scanJaguar(root: string, titles: Record<string, string> = {}): Promise<JaguarGame[]> {
  return scanDiscImages(root, { platform: 'jaguar', images: /\.(j64|jag|rom|abs|cof|bin|zip)$/i, playlists: false, titles })
}
