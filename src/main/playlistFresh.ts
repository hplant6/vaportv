import { join } from 'node:path'
import { homedir } from 'node:os'
import { smartSearch } from './claudeSearch'
import { loadConfig } from './config'
import { playlistLibrary } from './library/playlistLibrary'
import { readPlaylists, remakePlaylist } from './playlists'

// Keep it fresh for game playlists Claude made from voice search ("make a playlist of co-op
// games"): once a day it's asked again, with the whole library as it is now, so a game installed
// or a film added since can join. Checked as Home loads; one that can't be made (no Claude Code,
// no answer) keeps its games and isn't tried again for an hour.

/** Made again when it's older than this. */
export const FRESH_MS = 24 * 60 * 60_000
const RETRY_MS = 60 * 60_000
/** Its own prompt file: voice search's list (with apps, in the screen's order) keeps its prompt cache. */
const PROMPT_FILE = join(homedir(), '.cache', 'steamtv', 'claude-fresh.txt')

const tried = new Map<string, number>()
let running: Promise<boolean> | null = null

/** Due: kept fresh, made by Claude, last made a day ago or more, and not just tried. */
export function due(p: { id: string; request?: string; fresh?: boolean; updated?: number }, now: number, lastTry = 0): boolean {
  return !!p.fresh && !!p.request && now - (p.updated ?? 0) >= FRESH_MS && now - lastTry >= RETRY_MS
}

/** The ones due, made again; true if any changed. One run at a time. */
export function freshenGamePlaylists(): Promise<boolean> {
  running ??= (async () => {
    const now = Date.now()
    const list = (await readPlaylists()).filter((p) => due(p, now, tried.get(p.id)))
    if (!list.length) return false
    const library = await playlistLibrary(await loadConfig())
    if (!library.length) return false
    let changed = false
    for (const p of list) {
      tried.set(p.id, now)
      const found = await smartSearch(p.request!, library.map((l) => l.line), {}, PROMPT_FILE)
      // Only a playlist answer counts (a request heard as "play X" isn't one to remake from).
      if (!found?.playlist || !found.picks.length) continue
      await remakePlaylist(p.id, found.picks.map((n) => library[n].id))
      changed = true
    }
    return changed
  })().finally(() => (running = null))
  return running
}
