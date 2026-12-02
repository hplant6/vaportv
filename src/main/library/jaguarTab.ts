import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { jaguarEmulator, RETROARCH, VIRTUALJAGUAR_CORE } from './emulators'
import { scanJaguar, type JaguarGame } from './jaguar'

export function jaguarRoot(config: Config): string {
  return process.env.STEAMTV_JAGUAR_ROMS ?? join(romRoot(config), 'atarijaguar')
}

export async function loadJaguarGames(config: Config): Promise<JaguarGame[]> {
  return scanJaguar(jaguarRoot(config), config.jaguarTitles)
}

function asEmulated(game: JaguarGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'jaguar', artKey: `jaguar:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function jaguarGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadJaguarGames(config)).map(asEmulated))
}

export async function loadJaguarTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await jaguarGames(config), config.jaguarLayout ?? 'rows', recentsLayout(config, 'jaguar'))
}

export function fillJaguarArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('jaguar', config.steamGridDbKey, () => jaguarGames(config), onUpdate)
}

/** BigPEmu with the game (its own settings say full-screen), else RetroArch's Virtual Jaguar core, full-screen. */
export function jaguarCommand(config: Config, game: JaguarGame): { command: string; args: string[]; emulator: string } {
  const bigpemu = jaguarEmulator(config)
  if (bigpemu) return { command: bigpemu, args: [game.path], emulator: 'BigPEmu' }
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.virtualJaguarCore ?? VIRTUALJAGUAR_CORE, '-f', game.path], emulator: 'Virtual Jaguar' }
}
