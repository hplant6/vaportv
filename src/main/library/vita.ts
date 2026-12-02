import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cleanPs3Title, parseSfo } from './ps3'

export interface VitaGame {
  /** `psvita:<title id>` */
  id: string
  title: string
  /** e.g. PCSE00120 */
  titleId: string
  /** Its folder under Vita3K's ux0/app. */
  path: string
  /** The game's own 960×544 background, a fallback for wide art. */
  picture?: string
}

/** Vita3K's storage folder (its "pref-path", holding ux0/) from its config.yml, if it names one. */
export function vitaPrefPath(configYml: string): string | undefined {
  const value = /^pref-path:\s*(.*)$/m.exec(configYml)?.[1]?.trim().replace(/^['"]|['"]$/g, '')
  return value || undefined
}

/**
 * Vita games installed in Vita3K (ux0/app/<title id>, named from sce_sys/param.sfo).
 * Only games (category gd…): Vita3K's own system apps and any utilities aren't listed.
 */
export async function scanVita(ux0: string, titles: Record<string, string> = {}): Promise<VitaGame[]> {
  const games: VitaGame[] = []
  const apps = join(ux0, 'app')
  for (const entry of await readdir(apps, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory()) continue
    const folder = join(apps, entry.name)
    const param = parseSfo(await readFile(join(folder, 'sce_sys', 'param.sfo')).catch(() => Buffer.alloc(0)))
    if (!String(param.CATEGORY ?? '').startsWith('gd')) continue
    const titleId = String(param.TITLE_ID ?? entry.name)
    const picture = join(folder, 'sce_sys', 'pic0.png')
    games.push({
      id: `psvita:${titleId}`,
      title: titles[titleId] ?? cleanPs3Title(String(param.TITLE ?? param.STITLE ?? entry.name)),
      titleId,
      path: folder,
      picture: existsSync(picture) ? picture : undefined
    })
  }
  return games.sort((a, b) => a.title.localeCompare(b.title))
}
