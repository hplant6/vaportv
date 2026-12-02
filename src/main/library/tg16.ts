import { scanDiscImages, type DiscGame } from './discs'

export type Tg16Game = DiscGame

/** TurboGrafx-16 HuCards for Beetle PCE: No-Intro dumps (.pce; SuperGrafx .sgx), loose or zipped. */
export function scanTg16(root: string, titles: Record<string, string> = {}): Promise<Tg16Game[]> {
  return scanDiscImages(root, { platform: 'tg16', images: /\.(pce|sgx|zip|7z)$/i, playlists: false, titles })
}

/** TurboGrafx-CD discs for Beetle PCE: Redump .chd, .cue (with their tracks) or .ccd; multi-disc games in a folder of their own. */
export function scanTgCd(root: string, titles: Record<string, string> = {}): Promise<Tg16Game[]> {
  return scanDiscImages(root, { platform: 'tgcd', images: /\.(chd|cue|ccd)$/i, playlists: true, titles })
}
