import { existsSync } from 'node:fs'
import { readdir, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import type { IntroSettings } from '../shared/types'
import type { Config } from './config'
import { copyInto, VIDEO as VIDEO_FILE } from './browse'
import { artUrl } from './library/art'

// The intro video played as pistonTV opens: pistonTV's own (shipped in the page's public
// folder), any video in INTRO_FOLDER (added from Settings → General or put there by hand),
// or none. Chosen in Settings → General.

// Named for vaporTV before the rename to pistonTV: a box that already has that folder keeps using it.
const FORMER_INTRO_FOLDER = join(homedir(), 'Videos', 'vaporTV Intros')
export const INTRO_FOLDER = existsSync(FORMER_INTRO_FOLDER) ? FORMER_INTRO_FOLDER : join(homedir(), 'Videos', 'pistonTV Intros')
/** The page-relative path of pistonTV's own intro. */
const DEFAULT_INTRO = 'intro/vaportv.webm'
const VIDEO = new Set(['.mp4', '.webm', '.mkv', '.mov', '.m4v'])

async function folderVideos(): Promise<string[]> {
  const names = await readdir(INTRO_FOLDER).catch(() => [] as string[])
  return names.filter((name) => VIDEO.has(extname(name).toLowerCase()) && !name.startsWith('.')).sort((a, b) => a.localeCompare(b))
}

/** The choices, the one chosen (falling back to pistonTV's if its file has gone), and what to play. */
export async function introSettings(config: Config): Promise<IntroSettings> {
  const videos = await folderVideos()
  const wanted = config.introVideo ?? 'default'
  const choice = wanted === 'off' || wanted === 'default' || videos.includes(wanted) ? wanted : 'default'
  return {
    choice,
    url: choice === 'off' ? null : choice === 'default' ? DEFAULT_INTRO : artUrl(join(INTRO_FOLDER, choice)),
    choices: [
      { id: 'off', name: 'Off' },
      { id: 'default', name: 'pistonTV' },
      // A file's name, without its extension, as its title.
      ...videos.map((name) => ({ id: name, name: name.slice(0, -extname(name).length) }))
    ],
    folder: INTRO_FOLDER.replace(homedir(), '~')
  }
}

/** Copies a video into the intro folder; returns its file name there (its choice id). */
export async function addIntro(source: string): Promise<string> {
  if (!VIDEO_FILE.test(source)) throw new Error("That isn't a video pistonTV can play")
  const target = await copyInto(source, INTRO_FOLDER)
  return basename(target)
}

/** Deletes one of your intros from the folder (by its file name there). */
export async function removeIntro(file: string): Promise<void> {
  // Only a name in the folder, never a path elsewhere.
  if (basename(file) !== file || !(await folderVideos()).includes(file)) throw new Error('No such intro')
  await unlink(join(INTRO_FOLDER, file))
}
