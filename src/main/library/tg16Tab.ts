import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { discContent, dumpName } from './discs'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { romRoot } from './emudeck'
import { pceCoreFile, RETROARCH } from './emulators'
import { scanTg16, scanTgCd, type Tg16Game } from './tg16'

// One TurboGrafx-16 tab for EmuDeck's roms/tg16 (HuCards, ids tg16:) and roms/tg-cd (CDs, ids tgcd:).

export function tg16Root(config: Config): string {
  return process.env.STEAMTV_TG16_ROMS ?? join(romRoot(config), 'tg16')
}

export function tgCdRoot(config: Config): string {
  return process.env.STEAMTV_TGCD_ROMS ?? join(romRoot(config), 'tg-cd')
}

export function loadTg16HuCards(config: Config): Promise<Tg16Game[]> {
  return scanTg16(tg16Root(config), config.tg16Titles)
}

export function loadTgCdGames(config: Config): Promise<Tg16Game[]> {
  return scanTgCd(tgCdRoot(config), config.tgcdTitles)
}

/** Both folders' games, A–Z. */
export async function loadTg16Games(config: Config): Promise<Tg16Game[]> {
  const [cards, cds] = await Promise.all([loadTg16HuCards(config), loadTgCdGames(config)])
  return [...cards, ...cds].sort((a, b) => a.title.localeCompare(b.title))
}

function asEmulated(game: Tg16Game): EmulatedGame {
  const platform = game.id.startsWith('tgcd:') ? 'tgcd' : 'tg16'
  return { id: game.id, path: game.path, title: game.title, platform, artKey: `${platform}:${game.title}`, thumbnailNames: [dumpName(game)] }
}

export async function tg16Games(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadTg16Games(config)).map(asEmulated))
}

export async function loadTg16Tab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await tg16Games(config), config.tg16Layout ?? 'rows', recentsLayout(config, 'tg16'))
}

export function fillTg16Art(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('tg16', config.steamGridDbKey, () => tg16Games(config), onUpdate)
}

/** What RetroArch opens: the HuCard or disc, or a .m3u of every disc for Disc Control. */
export function tg16Content(game: Tg16Game): Promise<string> {
  return discContent(game)
}

/**
 * RetroArch (Flatpak) with Beetle PCE (else Beetle PCE Fast), full-screen. CDs need the System Card
 * BIOS (syscard3.pce) in RetroArch's system folder.
 */
export function pceCommand(config: Config, content: string): { command: string; args: string[] } {
  const [command, ...args] = config.retroarch ?? RETROARCH
  return { command, args: [...args, '-L', pceCoreFile(config), '-f', content] }
}
