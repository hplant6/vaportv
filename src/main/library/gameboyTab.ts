import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { gameBoyCoreFile, RETROARCH } from './emulators'
import { scanGameBoy, type GameBoyGame, type GameBoyModel } from './gameboy'

// The Game Boy tab (EmuDeck's roms/gb) and the Game Boy Color tab (roms/gbc): the same
// cartridge dumps and the same RetroArch core, a tab (and a console) each.

export function gbRoot(config: Config): string {
  return process.env.STEAMTV_GB_ROMS ?? join(romRoot(config), 'gb')
}

export function gbcRoot(config: Config): string {
  return process.env.STEAMTV_GBC_ROMS ?? join(romRoot(config), 'gbc')
}

export function loadGbGames(config: Config): Promise<GameBoyGame[]> {
  return scanGameBoy(gbRoot(config), 'gb', config.gbTitles)
}

export function loadGbcGames(config: Config): Promise<GameBoyGame[]> {
  return scanGameBoy(gbcRoot(config), 'gbc', config.gbcTitles)
}

function asEmulated(model: GameBoyModel, game: GameBoyGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: model, artKey: `${model}:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function gbGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadGbGames(config)).map((game) => asEmulated('gb', game)))
}

export async function gbcGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadGbcGames(config)).map((game) => asEmulated('gbc', game)))
}

export async function loadGbTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await gbGames(config), config.gbLayout ?? 'rows', recentsLayout(config, 'gb'))
}

export async function loadGbcTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await gbcGames(config), config.gbcLayout ?? 'rows', recentsLayout(config, 'gbc'))
}

export function fillGbArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('gb', config.steamGridDbKey, () => gbGames(config), onUpdate)
}

export function fillGbcArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('gbc', config.steamGridDbKey, () => gbcGames(config), onUpdate)
}

/** RetroArch (Flatpak) with the Game Boy core (Gambatte, else SameBoy or mGBA), full-screen. */
export function gameBoyCommand(config: Config, game: GameBoyGame): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', gameBoyCoreFile(config), '-f', game.path] }
}
