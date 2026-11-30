import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { GamePlaylist, PlaylistPlace } from '../shared/types'
import { isGrid, type SectionStyle } from '../shared/tabSections'

// Game playlists: your own lists of games from any console and Steam (as ES-DE's custom
// collections). Each shows as a row on Home, in a tab's left bar, or both, as set in Settings
// → Home. Kept in the order made (or as moved in Settings), games in the order added. Games
// are kept by id, so a game on a drive that isn't plugged in stays in its playlist and
// comes back with the drive.

const FILE = join(homedir(), '.local', 'share', 'steamtv', 'playlists.json')

export async function readPlaylists(): Promise<GamePlaylist[]> {
  try {
    const stored = JSON.parse(await readFile(FILE, 'utf8'))
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

let changing: Promise<unknown> = Promise.resolve()

/** One change at a time: read, change, write back (two at once would lose one). */
function change<T>(edit: (playlists: GamePlaylist[]) => { next: GamePlaylist[]; result: T }): Promise<T> {
  const run = changing.then(async () => {
    const { next, result } = edit(await readPlaylists())
    await mkdir(dirname(FILE), { recursive: true })
    await writeFile(`${FILE}.tmp`, JSON.stringify(next, null, 1))
    await rename(`${FILE}.tmp`, FILE)
    return result
  })
  changing = run.catch(() => {})
  return run
}

/** Where it shows: as saved (nowhere, switched off everywhere), or Home for one made before there was a choice. */
export function placesOf(playlist: GamePlaylist): PlaylistPlace[] {
  return playlist.showOn ?? ['home']
}

export const showsOn = (playlist: GamePlaylist, place: PlaylistPlace): boolean => placesOf(playlist).includes(place)

// The edits themselves, kept apart from the file for tests.

export function withNew(playlists: GamePlaylist[], name: string, id: string, showOn: PlaylistPlace[], item?: string | string[], request?: string): GamePlaylist[] {
  const items = [...new Set(item === undefined ? [] : Array.isArray(item) ? item : [item])]
  return [...playlists, { id, name, items, showOn: showOn.length ? [...new Set(showOn)] : ['home'], ...(request ? { request, updated: Date.now() } : {}) }]
}

/** Several in (at the end, in order) or out at once; `changed` is how many weren't already so. */
export function withItems(playlists: GamePlaylist[], playlist: string, items: string[], add: boolean): { next: GamePlaylist[]; changed: number } {
  let changed = 0
  const next = playlists.map((p) => {
    if (p.id !== playlist) return p
    const had = new Set(p.items)
    if (add) {
      const fresh = [...new Set(items)].filter((i) => !had.has(i))
      changed = fresh.length
      return { ...p, items: [...p.items, ...fresh] }
    }
    const out = new Set(items)
    const kept = p.items.filter((i) => !out.has(i))
    changed = p.items.length - kept.length
    return { ...p, items: kept }
  })
  return { next, changed }
}

/** Made again by Claude (Keep it fresh): its games replaced, and when. */
export function withRemade(playlists: GamePlaylist[], playlist: string, items: string[], at: number): GamePlaylist[] {
  return playlists.map((p) => (p.id === playlist ? { ...p, items: [...new Set(items)], updated: at } : p))
}

export function withFresh(playlists: GamePlaylist[], playlist: string, on: boolean): GamePlaylist[] {
  return playlists.map((p) => (p.id === playlist && p.request ? { ...p, fresh: on } : p))
}

/** Where it shows; nowhere, with `showOn` empty (kept, and still in Settings, to switch back on). */
export function withShowOn(playlists: GamePlaylist[], playlist: string, showOn: PlaylistPlace[]): GamePlaylist[] {
  return playlists.map((p) => (p.id === playlist ? { ...p, showOn: [...new Set(showOn)] } : p))
}

/** Puts the game in the playlist, or takes it out; `on` is whether it's in it now. */
export function withToggled(playlists: GamePlaylist[], playlist: string, item: string): { next: GamePlaylist[]; on: boolean } {
  let on = false
  const next = playlists.map((p) => {
    if (p.id !== playlist) return p
    on = !p.items.includes(item)
    return { ...p, items: on ? [...p.items, item] : p.items.filter((i) => i !== item) }
  })
  return { next, on }
}

/** One place up or down; unchanged at either end. */
export function withMoved(playlists: GamePlaylist[], playlist: string, direction: 'up' | 'down'): GamePlaylist[] {
  const i = playlists.findIndex((p) => p.id === playlist)
  const j = direction === 'up' ? i - 1 : i + 1
  if (i < 0 || j < 0 || j >= playlists.length) return playlists
  const next = [...playlists]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** In the order `ids` gives (Settings → Home's list, as moved); any it leaves out keep their places after them. */
export function withOrder(playlists: GamePlaylist[], ids: string[]): GamePlaylist[] {
  const byId = new Map(playlists.map((p) => [p.id, p]))
  const ordered = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
  return [...ordered, ...playlists.filter((p) => !ids.includes(p.id))]
}

export function orderPlaylists(ids: string[]): Promise<void> {
  return change((playlists) => ({ next: withOrder(playlists, ids), result: undefined }))
}

/**
 * How it shows on Home. Home has room for one grid, at the bottom (a grid scrolls on and on):
 * another playlist that was a grid goes back to a carousel.
 */
export function withHomeStyle(playlists: GamePlaylist[], playlist: string, style: SectionStyle): GamePlaylist[] {
  return playlists.map((p) =>
    p.id === playlist ? { ...p, homeStyle: style } : isGrid(style) && p.homeStyle && isGrid(p.homeStyle) ? { ...p, homeStyle: 'carousel' } : p
  )
}

export function setPlaylistHomeStyle(playlist: string, style: SectionStyle): Promise<void> {
  return change((playlists) => ({ next: withHomeStyle(playlists, playlist, style), result: undefined }))
}

export function createPlaylist(name: string, showOn: PlaylistPlace[], item?: string): Promise<string> {
  const id = `gp${Date.now().toString(36)}`
  return change((playlists) => ({ next: withNew(playlists, name, id, showOn, item), result: id }))
}

/** A Home playlist made whole (Claude's, from voice search), remembering what was asked. */
export function createPlaylistFrom(name: string, items: string[], request: string): Promise<string> {
  const id = `gp${Date.now().toString(36)}`
  return change((playlists) => ({ next: withNew(playlists, name, id, ['home'], items, request), result: id }))
}

export function setPlaylistShowOn(playlist: string, showOn: PlaylistPlace[]): Promise<void> {
  return change((playlists) => ({ next: withShowOn(playlists, playlist, showOn), result: undefined }))
}

export function togglePlaylistItem(playlist: string, item: string): Promise<boolean> {
  return change((playlists) => {
    const { next, on } = withToggled(playlists, playlist, item)
    return { next, result: on }
  })
}

export function renamePlaylist(playlist: string, name: string): Promise<void> {
  return change((playlists) => ({ next: playlists.map((p) => (p.id === playlist ? { ...p, name } : p)), result: undefined }))
}

export function movePlaylist(playlist: string, direction: 'up' | 'down'): Promise<void> {
  return change((playlists) => ({ next: withMoved(playlists, playlist, direction), result: undefined }))
}

export function deletePlaylist(playlist: string): Promise<void> {
  return change((playlists) => ({ next: playlists.filter((p) => p.id !== playlist), result: undefined }))
}

export function changePlaylistItems(playlist: string, items: string[], add: boolean): Promise<number> {
  return change((playlists) => {
    const { next, changed } = withItems(playlists, playlist, items, add)
    return { next, result: changed }
  })
}

export function remakePlaylist(playlist: string, items: string[], at = Date.now()): Promise<void> {
  return change((playlists) => ({ next: withRemade(playlists, playlist, items, at), result: undefined }))
}

export function setPlaylistFresh(playlist: string, on: boolean): Promise<void> {
  return change((playlists) => ({ next: withFresh(playlists, playlist, on), result: undefined }))
}

/** A deleted game: out of every playlist. */
export async function forgetInPlaylists(item: string): Promise<void> {
  if (!(await readPlaylists()).some((p) => p.items.includes(item))) return
  await change((playlists) => ({ next: playlists.map((p) => ({ ...p, items: p.items.filter((i) => i !== item) })), result: undefined }))
}
