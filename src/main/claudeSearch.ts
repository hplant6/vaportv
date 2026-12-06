import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { claudeBin, toolEnv } from './claude'
import { ownHelper } from './helpers'
import type { SearchContext, SmartPicks } from '../shared/types'

// Voice search, smarter with Claude: when Claude Code is on this box and signed in, what was
// heard goes to it with the library (apps and games, one numbered line each), and it says
// which lines were meant: a title half-heard or misheard, a game described ("the blue
// hedgehog one"), or a kind of thing ("something to race in"). Asked for a playlist ("make a
// playlist of co-op games", "a Christmas movie night"), it picks for one and names it, and the
// screen offers to save it. Given their playlists, it can put things in one or take them out
// ("add this to Co-op Night") or show one. Keep it fresh asks the same way, from the main process. Without Claude Code, or if it fails or takes too long, search works
// as it always has (the screen keeps its own results).

/** The small, quick model: an answer in a few seconds. */
const MODEL = 'haiku'
/** Longer than this and the screen's own results stand. */
const TIMEOUT_MS = 15_000
/** The prompt goes in a file: a big library is too long for one argument. Kept the same while the library is, so Claude's prompt cache serves the next search. */
const PROMPT_FILE = join(homedir(), '.cache', 'steamtv', 'claude-search.txt')

const INSTRUCTIONS = `You are the voice search of pistonTV, a TV front end for games and apps. A spoken request arrives from speech recognition, so expect misheard words: match by sound and meaning, not only spelling. Pick what in the library below the person most likely means.
- They may name a title loosely or partly, describe a game (a character, a series, a genre, "that racing one"), or ask for a kind of thing ("something co-op", "a fighting game").
- Words like play, open, launch, start, find, show me are commands, not part of the title.
- Reply with JSON only, nothing else: {"picks": [line numbers of every good match, best first, at most 60], "start": true or false, "playlist": null, "change": null, "open": null}
- "start": true only when they asked to play, open, start or launch one specific thing and your first pick is surely it.
- Asked to make, create or build a playlist (or a list or collection) of something: "playlist" is a short name for it (2 to 5 words, no quotes or emoji), "start" is false, and "picks" is every line that belongs in it (games, films and shows alike, as they asked), in a good order. Otherwise "playlist" is null.
- Their own playlists may follow the request, numbered. Asked to add something to one of them, or take something out of one: "change" is {"playlist": its number, "add": true to add or false to take out}, "picks" is the lines to add or take out, and "start" is false. "This", "it" or "that" means the selected line, when one is given. Otherwise "change" is null.
- Asked to show, open or play one of their playlists: "open" is its number, "picks" is [], "start" is false. Otherwise "open" is null.
- Nothing fits: {"picks": [], "start": false, "playlist": null}

Library (line number, title, and in brackets its platform, "app", "film" or "show", with a year where known):
`

/** Its reply's JSON, read leniently (a fence or a word around it). */
export function readPicks(text: string, lines: number, playlists = 0): SmartPicks | null {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  try {
    const parsed = JSON.parse(json) as { picks?: unknown; start?: unknown; playlist?: unknown; change?: { playlist?: unknown; add?: unknown } | null; open?: unknown }
    if (!Array.isArray(parsed.picks)) return null
    const picks = [...new Set(parsed.picks.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < lines))]
    const ofTheirs = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < playlists
    // One of their playlists changed or shown: only ever one of the playlists that was sent.
    if (parsed.change && ofTheirs(parsed.change.playlist) && picks.length) return { picks, start: false, change: { playlist: parsed.change.playlist, add: parsed.change.add !== false } }
    if (ofTheirs(parsed.open)) return { picks: [], start: false, open: parsed.open }
    const playlist = typeof parsed.playlist === 'string' ? parsed.playlist.replace(/["“”]/g, '').trim().slice(0, 60) : ''
    // A playlist is never started, only offered.
    if (playlist) return { picks, start: false, playlist }
    return { picks, start: parsed.start === true && picks.length > 0 }
  } catch {
    return null
  }
}

async function writePrompt(library: string[], file: string): Promise<void> {
  const prompt = INSTRUCTIONS + library.map((line, i) => `${i} ${line.replace(/\s+/g, ' ')}`).join('\n') + '\n'
  if (existsSync(file) && (await readFile(file, 'utf8').catch(() => '')) === prompt) return
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, prompt)
}

/**
 * What's sent as the request: what was heard, then their playlists and the selected line when
 * there are any. They change from one search to the next, so they're here and not in the
 * prompt file (which is kept the same for the prompt cache).
 */
export function searchMessage(heard: string, context: SearchContext = {}): string {
  const lines = [heard.trim()]
  if (context.playlists?.length) lines.push('', 'Their playlists:', ...context.playlists.map((name, i) => `${i} ${name.replace(/\s+/g, ' ')}`))
  if (context.selected !== undefined) lines.push('', `Selected: line ${context.selected}`)
  return lines.join('\n')
}

/** Claude's picks from `library` for what was heard; null without Claude Code, or if it fails or takes too long. */
export async function smartSearch(heard: string, library: string[], context: SearchContext = {}, promptFile = PROMPT_FILE): Promise<SmartPicks | null> {
  const bin = claudeBin()
  if (!bin || !heard.trim() || !library.length) return null
  await writePrompt(library, promptFile)
  const message = searchMessage(heard, context)
  const args = ['-p', '--model', MODEL, '--tools', '', '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands', '--system-prompt-file', promptFile, '--output-format', 'json', message]
  return new Promise((resolve) => {
    const child = spawn(bin, args, { cwd: tmpdir(), stdio: ['ignore', 'pipe', 'ignore'], env: toolEnv() })
    ownHelper(child)
    let out = ''
    const timer = setTimeout(() => {
      child.kill()
      resolve(null)
    }, TIMEOUT_MS)
    child.stdout.on('data', (chunk: Buffer) => (out += chunk))
    child.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
    child.on('close', () => {
      clearTimeout(timer)
      try {
        const reply = JSON.parse(out) as { is_error?: boolean; result?: string }
        resolve(reply.is_error || typeof reply.result !== 'string' ? null : readPicks(reply.result, library.length, context.playlists?.length ?? 0))
      } catch {
        // Not signed in, or no answer: the screen's own results stand.
        resolve(null)
      }
    })
  })
}
