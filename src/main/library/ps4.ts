import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cleanPs3Title, parseSfo } from './ps3'

export interface Ps4Game {
  /** `ps4:<title id>` */
  id: string
  title: string
  /** e.g. CUSA00900 */
  titleId: string
  /** The game's folder (eboot.bin and sce_sys/ inside). */
  path: string
  /** What ShadPS4 boots. */
  eboot: string
  /** The game's own 1920×1080 background, a fallback for wide art. */
  picture?: string
}

/**
 * The folder holding eboot.bin: the given one, or one level down (a game dumped into
 * its own folder, e.g. "Bloodborne/CUSA00900").
 */
async function findGame(folder: string): Promise<string | null> {
  if (existsSync(join(folder, 'eboot.bin'))) return folder
  for (const sub of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (sub.isDirectory() && existsSync(join(folder, sub.name, 'eboot.bin'))) return join(folder, sub.name)
  }
  return null
}

/**
 * PS4 games for ShadPS4: dumped game folders (eboot.bin, sce_sys/param.sfo) under the
 * root, named from their param.sfo. Updates (ShadPS4's "<id>-UPDATE" / "-patch" folders,
 * category gp) and add-ons (ac) are the game's, not games of their own.
 */
export async function scanPs4(root: string, titles: Record<string, string> = {}): Promise<Ps4Game[]> {
  const games = new Map<string, Ps4Game>()
  for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || /-(update|patch)$/i.test(entry.name)) continue
    const folder = await findGame(join(root, entry.name))
    if (!folder) continue
    const param = parseSfo(await readFile(join(folder, 'sce_sys', 'param.sfo')).catch(() => Buffer.alloc(0)))
    const category = String(param.CATEGORY ?? 'gd')
    if (category.startsWith('gp') || category === 'ac') continue
    const titleId = String(param.TITLE_ID ?? entry.name)
    if (games.has(titleId)) continue
    const picture = ['pic1.png', 'pic0.png'].map((name) => join(folder, 'sce_sys', name)).find((path) => existsSync(path))
    games.set(titleId, {
      id: `ps4:${titleId}`,
      title: titles[titleId] ?? cleanPs3Title(String(param.TITLE ?? entry.name)),
      titleId,
      path: folder,
      eboot: join(folder, 'eboot.bin'),
      picture
    })
  }
  return [...games.values()].sort((a, b) => a.title.localeCompare(b.title))
}
