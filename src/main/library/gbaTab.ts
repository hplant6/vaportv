import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { MGBA_CORE, RETROARCH } from './emulators'
import { scanGba, type GbaGame } from './gba'

export function gbaRoot(config: Config): string {
  return process.env.STEAMTV_GBA_ROMS ?? join(romRoot(config), 'gba')
}

export async function loadGbaGames(config: Config): Promise<GbaGame[]> {
  return scanGba(gbaRoot(config), config.gbaTitles)
}

function asEmulated(game: GbaGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'gba', artKey: `gba:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function gbaGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadGbaGames(config)).map(asEmulated))
}

export async function loadGbaTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await gbaGames(config), config.gbaLayout ?? 'rows', recentsLayout(config, 'gba'))
}

export function fillGbaArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('gba', config.steamGridDbKey, () => gbaGames(config), onUpdate)
}

/** RetroArch (Flatpak) with the mGBA core, full-screen. RetroArch unzips zipped dumps itself. */
export function mgbaCommand(config: Config, game: GbaGame): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.mgbaCore ?? MGBA_CORE, '-f', game.path] }
}
