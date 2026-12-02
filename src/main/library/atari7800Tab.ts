import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { scanAtari7800, type Atari7800Game } from './atari7800'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { PROSYSTEM_CORE, RETROARCH } from './emulators'

export function atari7800Root(config: Config): string {
  return process.env.STEAMTV_ATARI7800_ROMS ?? join(romRoot(config), 'atari7800')
}

export async function loadAtari7800Games(config: Config): Promise<Atari7800Game[]> {
  return scanAtari7800(atari7800Root(config), config.atari7800Titles)
}

function asEmulated(game: Atari7800Game): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'atari7800', artKey: `atari7800:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function atari7800Games(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadAtari7800Games(config)).map(asEmulated))
}

export async function loadAtari7800Tab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await atari7800Games(config), config.atari7800Layout ?? 'rows', recentsLayout(config, 'atari7800'))
}

export function fillAtari7800Art(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('atari7800', config.steamGridDbKey, () => atari7800Games(config), onUpdate)
}

/** RetroArch (Flatpak) with the ProSystem core, full-screen. RetroArch unzips zipped dumps itself. */
export function prosystemCommand(config: Config, game: Atari7800Game): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.prosystemCore ?? PROSYSTEM_CORE, '-f', game.path] }
}
