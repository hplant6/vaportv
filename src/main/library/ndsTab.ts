import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { MELONDS } from './emulators'
import { scanNds, type NdsGame } from './nds'

export function ndsRoot(config: Config): string {
  return process.env.STEAMTV_NDS_ROMS ?? join(romRoot(config), 'nds')
}

export async function loadNdsGames(config: Config): Promise<NdsGame[]> {
  return scanNds(ndsRoot(config), config.ndsTitles)
}

function asEmulated(game: NdsGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'nds', artKey: `nds:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function ndsGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadNdsGames(config)).map(asEmulated))
}

export async function loadNdsTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await ndsGames(config), config.ndsLayout ?? 'rows', recentsLayout(config, 'nds'))
}

export function fillNdsArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('nds', config.steamGridDbKey, () => ndsGames(config), onUpdate)
}

/** melonDS (Flatpak) with the game, full-screen; how its two screens sit is melonDS's own setting. */
export function melondsCommand(config: Config, game: NdsGame): { command: string; args: string[] } {
  const [command, ...args] = config.melonds ?? MELONDS
  return { command, args: [...args, '-f', game.path] }
}
