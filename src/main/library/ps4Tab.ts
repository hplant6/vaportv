import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { shadps4Path } from './emulators'
import { scanPs4, type Ps4Game } from './ps4'

export function ps4Root(config: Config): string {
  return process.env.STEAMTV_PS4_ROMS ?? join(romRoot(config), 'ps4')
}

export async function loadPs4Games(config: Config): Promise<Ps4Game[]> {
  return scanPs4(ps4Root(config), config.ps4Titles)
}

function asEmulated(game: Ps4Game): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'ps4', artKey: `ps4:${game.titleId}`, localWide: game.picture }
}

export async function ps4Games(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadPs4Games(config)).map(asEmulated))
}

export async function loadPs4Tab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await ps4Games(config), config.ps4Layout ?? 'rows', recentsLayout(config, 'ps4'))
}

export function fillPs4Art(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('ps4', config.steamGridDbKey, () => ps4Games(config), onUpdate)
}

/** ShadPS4 booting the game's eboot.bin straight away, full-screen (its game list never shows). */
export function shadps4Command(config: Config, game: Ps4Game): { command: string; args: string[] } {
  return { command: shadps4Path(config), args: ['-g', game.eboot, '-f', 'true'] }
}
