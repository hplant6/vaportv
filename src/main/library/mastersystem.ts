import { scanDiscImages, type DiscGame } from './discs'

export type MasterSystemGame = DiscGame

/** Master System games for Genesis Plus GX: No-Intro cartridge and card dumps (.sms), loose or zipped. */
export function scanMasterSystem(root: string, titles: Record<string, string> = {}): Promise<MasterSystemGame[]> {
  return scanDiscImages(root, { platform: 'mastersystem', images: /\.(sms|zip|7z)$/i, playlists: false, titles })
}
