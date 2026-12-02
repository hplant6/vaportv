import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { lynxCoreFile, RETROARCH } from './emulators'
import { scanLynx, type LynxGame } from './lynx'

export function lynxRoot(config: Config): string {
  return process.env.STEAMTV_LYNX_ROMS ?? join(romRoot(config), 'atarilynx')
}

export async function loadLynxGames(config: Config): Promise<LynxGame[]> {
  return scanLynx(lynxRoot(config), config.lynxTitles)
}

function asEmulated(game: LynxGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'lynx', artKey: `lynx:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function lynxGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadLynxGames(config)).map(asEmulated))
}

export async function loadLynxTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await lynxGames(config), config.lynxLayout ?? 'rows', recentsLayout(config, 'lynx'))
}

export function fillLynxArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('lynx', config.steamGridDbKey, () => lynxGames(config), onUpdate)
}

/** RetroArch (Flatpak) with the Lynx core (Handy, else Beetle Lynx), full-screen. Both want lynxboot.img in RetroArch's system folder. */
export function lynxCommand(config: Config, game: LynxGame): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', lynxCoreFile(config), '-f', game.path] }
}
