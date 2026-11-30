import type { Config } from '../config'
import { catalog } from '../media/servers'
import { mediaKey } from '../../shared/mediaKey'
import { mediaLine } from '../../shared/playlistLines'
import { emulatedGames, hasSteam, steamRoot } from './recents'
import { activeUserDir, steamGames } from './steam'
import { shortcutId, shortcutTabGames, steamId } from './steamTab'

// Everything a game playlist can hold, one line each as voice search lists it ("Title (platform)",
// "Elf (film, 2003)"), with its playlist id: what Keep it fresh gives Claude to make one again.
// Names only, no art, so it's quick.

export async function playlistLibrary(config: Config): Promise<{ id: string; line: string }[]> {
  const out: { id: string; line: string }[] = []
  const root = steamRoot(config)
  const userDir = hasSteam(config) ? await activeUserDir(root).catch(() => null) : null
  if (userDir) {
    for (const game of await steamGames(root, userDir).catch(() => [])) out.push({ id: steamId(game.appid), line: `${game.title} (steam)` })
    for (const game of await shortcutTabGames(config, userDir).catch(() => [])) out.push({ id: shortcutId(game.appid), line: `${game.title} (steam)` })
  }
  for (const game of await emulatedGames(config).catch(() => [])) out.push({ id: game.id, line: `${game.title} (${game.platform})` })
  for (const item of await catalog().catch(() => [])) out.push({ id: mediaKey(item.source, item.id), line: mediaLine(item) })
  return out
}
