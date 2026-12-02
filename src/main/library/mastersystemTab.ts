import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { GENESIS_PLUS_GX_CORE, RETROARCH } from './emulators'
import { scanMasterSystem, type MasterSystemGame } from './mastersystem'

export function masterSystemRoot(config: Config): string {
  return process.env.STEAMTV_MASTERSYSTEM_ROMS ?? join(romRoot(config), 'mastersystem')
}

export async function loadMasterSystemGames(config: Config): Promise<MasterSystemGame[]> {
  return scanMasterSystem(masterSystemRoot(config), config.mastersystemTitles)
}

function asEmulated(game: MasterSystemGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'mastersystem', artKey: `mastersystem:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function masterSystemGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadMasterSystemGames(config)).map(asEmulated))
}

export async function loadMasterSystemTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await masterSystemGames(config), config.mastersystemLayout ?? 'rows', recentsLayout(config, 'mastersystem'))
}

export function fillMasterSystemArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('mastersystem', config.steamGridDbKey, () => masterSystemGames(config), onUpdate)
}

/** RetroArch (Flatpak) with Genesis Plus GX (the Genesis tab's core; it runs the Master System too), full-screen. */
export function masterSystemCommand(config: Config, game: MasterSystemGame): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.genesisPlusGxCore ?? GENESIS_PLUS_GX_CORE, '-f', game.path] }
}
