import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { discContent, dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { PCFX_CORE, RETROARCH } from './emulators'
import { scanPcfx, type PcfxGame } from './pcfx'

export function pcfxRoot(config: Config): string {
  return process.env.STEAMTV_PCFX_ROMS ?? join(romRoot(config), 'pcfx')
}

export async function loadPcfxGames(config: Config): Promise<PcfxGame[]> {
  return scanPcfx(pcfxRoot(config), config.pcfxTitles)
}

function asEmulated(game: PcfxGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'pcfx', artKey: `pcfx:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function pcfxGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadPcfxGames(config)).map(asEmulated))
}

export async function loadPcfxTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await pcfxGames(config), config.pcfxLayout ?? 'rows', recentsLayout(config, 'pcfx'))
}

export function fillPcfxArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('pcfx', config.steamGridDbKey, () => pcfxGames(config), onUpdate)
}

/** What RetroArch opens: the game's file, or a .m3u of every disc. */
export function pcfxContent(game: PcfxGame): Promise<string> {
  return discContent(game)
}

/** RetroArch (Flatpak) with Beetle PC-FX, full-screen. It needs the PC-FX BIOS, pcfx.rom, in RetroArch's system folder. */
export function pcfxCommand(config: Config, content: string): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', config.pcfxCore ?? PCFX_CORE, '-f', content] }
}
