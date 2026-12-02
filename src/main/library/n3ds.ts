import { scanDiscImages, type DiscGame } from './discs'

export type N3dsGame = DiscGame

/**
 * Nintendo 3DS games for Azahar: decrypted cartridge dumps (.3ds/.cci), executables (.cxi,
 * homebrew .3dsx) and title folders' .app. Installable .cia files are installed in Azahar, not opened.
 */
export function scanN3ds(root: string, titles: Record<string, string> = {}): Promise<N3dsGame[]> {
  return scanDiscImages(root, { platform: 'n3ds', images: /\.(3ds|cci|cxi|3dsx|app|zip|7z)$/i, playlists: false, titles })
}
