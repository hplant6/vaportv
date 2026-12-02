import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LibraryTab } from '../../shared/types'
import { recentsLayout, type Config } from '../config'
import { emulatedTab, fillEmulatedArt, withNames, type EmulatedGame } from './emulated'
import { emuDeckPaths } from './emudeck'
import { vita3kPath } from './emulators'
import { scanVita, vitaPrefPath, type VitaGame } from './vita'

/**
 * Vita3K's ux0 folder: set in config, else from Vita3K's config.yml (its pref-path), else
 * EmuDeck's storage folder for it, else Vita3K's default under ~/.local/share.
 */
export async function vitaUx0(config: Config): Promise<string> {
  if (process.env.STEAMTV_VITA_UX0) return process.env.STEAMTV_VITA_UX0
  if (config.vitaUx0) return config.vitaUx0
  const share = join(homedir(), '.local', 'share', 'Vita3K', 'Vita3K')
  for (const yml of [join(homedir(), '.config', 'Vita3K', 'config.yml'), join(share, 'config.yml')]) {
    const pref = vitaPrefPath(await readFile(yml, 'utf8').catch(() => ''))
    if (pref) return join(pref, 'ux0')
  }
  const roms = emuDeckPaths().romsPath
  const storage = roms ? join(roms, '..', 'storage', 'Vita3K', 'ux0') : undefined
  return storage && existsSync(storage) ? storage : join(share, 'ux0')
}

export async function loadVitaGames(config: Config): Promise<VitaGame[]> {
  return scanVita(await vitaUx0(config), config.vitaTitles)
}

function asEmulated(game: VitaGame): EmulatedGame {
  return { id: game.id, path: game.path, title: game.title, platform: 'psvita', artKey: `psvita:${game.titleId}`, localWide: game.picture }
}

export async function vitaGames(config: Config): Promise<EmulatedGame[]> {
  return withNames(config, (await loadVitaGames(config)).map(asEmulated))
}

export async function loadVitaTab(config: Config): Promise<LibraryTab> {
  return emulatedTab(await vitaGames(config), config.psvitaLayout ?? 'rows', recentsLayout(config, 'psvita'))
}

export function fillVitaArt(config: Config, onUpdate: () => void): void {
  fillEmulatedArt('psvita', config.steamGridDbKey, () => vitaGames(config), onUpdate)
}

/** Vita3K running the installed game by its title id, full-screen. */
export function vita3kCommand(config: Config, game: VitaGame): { command: string; args: string[] } {
  return { command: vita3kPath(config), args: ['-F', '-r', game.titleId] }
}
