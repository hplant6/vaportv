import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { discContent, dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { GENESIS_PLUS_GX_CORE, RETROARCH } from './emulators'
import { scanSegaCd, type SegaCdGame } from './segacd'

export function segaCdRoot(config: Config): string {
  return process.env.STEAMTV_SEGACD_ROMS ?? join(romRoot(config), 'segacd')
}

export async function loadSegaCdGames(config: Config): Promise<SegaCdGame[]> {
  return scanSegaCd(segaCdRoot(config), config.segacdTitles)
}

function asEmulated(game: SegaCdGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'segacd', artKey: `segacd:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function segaCdGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadSegaCdGames(config)).map(asEmulated))
}

export async function loadSegaCdTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await segaCdGames(config), config.segacdLayout ?? 'rows', recentsLayout(config, 'segacd'))
}

export function fillSegaCdArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('segacd', config.steamGridDbKey, () => segaCdGames(config), onUpdate)
}

/** What RetroArch opens: the game's file, or a .m3u of every disc for Disc Control. */
export function segaCdContent(game: SegaCdGame): Promise<string> {
  return discContent(game)
}

/**
 * RetroArch (Flatpak) with Genesis Plus GX, full-screen (the Genesis tab's core: it runs the Sega CD too,
 * given the Sega CD BIOS — bios_CD_U.bin, bios_CD_E.bin, bios_CD_J.bin — in RetroArch's system folder).
 */
export function segaCdCommand(config: Config, content: string): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.genesisPlusGxCore ?? GENESIS_PLUS_GX_CORE, '-f', content] }
}
