import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { GENESIS_PLUS_GX_CORE, RETROARCH } from './emulators'
import { scanGameGear, type GameGearGame } from './gamegear'

export function gameGearRoot(config: Config): string {
  return process.env.STEAMTV_GAMEGEAR_ROMS ?? join(romRoot(config), 'gamegear')
}

export async function loadGameGearGames(config: Config): Promise<GameGearGame[]> {
  return scanGameGear(gameGearRoot(config), config.gamegearTitles)
}

function asEmulated(game: GameGearGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'gamegear', artKey: `gamegear:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function gameGearGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadGameGearGames(config)).map(asEmulated))
}

export async function loadGameGearTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await gameGearGames(config), config.gamegearLayout ?? 'rows', recentsLayout(config, 'gamegear'))
}

export function fillGameGearArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('gamegear', config.steamGridDbKey, () => gameGearGames(config), onUpdate)
}

/** RetroArch (Flatpak) with Genesis Plus GX (the Genesis tab's core; it runs the Game Gear too), full-screen. */
export function gameGearCommand(config: Config, game: GameGearGame): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.genesisPlusGxCore ?? GENESIS_PLUS_GX_CORE, '-f', game.path] }
}
