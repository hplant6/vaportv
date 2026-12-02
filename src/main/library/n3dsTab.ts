import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { n3dsEmulator } from './emulators'
import { scanN3ds, type N3dsGame } from './n3ds'

export function n3dsRoot(config: Config): string {
  return process.env.STEAMTV_N3DS_ROMS ?? join(romRoot(config), 'n3ds')
}

export async function loadN3dsGames(config: Config): Promise<N3dsGame[]> {
  return scanN3ds(n3dsRoot(config), config.n3dsTitles)
}

function asEmulated(game: N3dsGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'n3ds', artKey: `n3ds:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function n3dsGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadN3dsGames(config)).map(asEmulated))
}

export async function loadN3dsTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await n3dsGames(config), config.n3dsLayout ?? 'rows', recentsLayout(config, 'n3ds'))
}

export function fillN3dsArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('n3ds', config.steamGridDbKey, () => n3dsGames(config), onUpdate)
}

/** Azahar (or the Lime3DS / Citra it grew from) with the game, full-screen; its screen layout is its own setting. */
export function azaharCommand(config: Config, game: N3dsGame): { command: string; args: string[] } {
  const [command, ...args] = n3dsEmulator(config)
  return { command, args: [...args, '-f', game.path] }
}
