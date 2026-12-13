import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { discContent, dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { NEOCD_CORE, RETROARCH } from './emulators'
import { scanNeoGeoCd, type NeoGeoCdGame } from './neogeocd'

export function neoGeoCdRoot(config: Config): string {
  return process.env.STEAMTV_NEOGEOCD_ROMS ?? join(romRoot(config), 'neogeocd')
}

export async function loadNeoGeoCdGames(config: Config): Promise<NeoGeoCdGame[]> {
  return scanNeoGeoCd(neoGeoCdRoot(config), config.neogeocdTitles)
}

function asEmulated(game: NeoGeoCdGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'neogeocd', artKey: `neogeocd:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function neoGeoCdGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadNeoGeoCdGames(config)).map(asEmulated))
}

export async function loadNeoGeoCdTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await neoGeoCdGames(config), config.neogeocdLayout ?? 'rows', recentsLayout(config, 'neogeocd'))
}

export function fillNeoGeoCdArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('neogeocd', config.steamGridDbKey, () => neoGeoCdGames(config), onUpdate)
}

/** What RetroArch opens: the game's file, or a .m3u of every disc. */
export function neoGeoCdContent(game: NeoGeoCdGame): Promise<string> {
  return discContent(game)
}

/**
 * RetroArch (Flatpak) with NeoCD, full-screen. It needs the Neo Geo CD BIOS (neocd_z.rom, or the front loader's
 * neocd_f.rom, or the top loader's neocd_t.rom, with 000-lo.lo) in RetroArch's system/neocd folder.
 */
export function neoGeoCdCommand(config: Config, content: string): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.neocdCore ?? NEOCD_CORE, '-f', content] }
}
