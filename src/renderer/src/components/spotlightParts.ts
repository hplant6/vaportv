import type { RecentItem, SpotlightDetails } from '../../../shared/types'
import { formatDate, formatPlaytime } from './cardText'

// The Shelf's choices that don't need the screen: which picture, which facts, how much of the description.

/** What fills the Shelf (Settings → Home → Shelf). */
export type PictureMode = 'art' | 'screenshot' | 'video' | 'cover'

/**
 * The picture behind it all, and whether it's a small one stretched (softened so it doesn't look it).
 * `mode` asks for a kind first: a screenshot, or the box art (a poster over its own softened colours);
 * a game without that kind gets its art, as with 'art' (and 'video', whose clip plays over this).
 */
export function backdropOf(item: RecentItem, d: SpotlightDetails, mode: PictureMode = 'art'): { url: string; soft: boolean; snap?: boolean; poster?: boolean } | null {
  if (mode === 'screenshot' && d.screenshot) return { url: d.screenshot, soft: false, snap: true }
  if (mode === 'cover' && item.cover) return { url: item.cover, soft: true, poster: true }
  if (d.backdrop && !d.snap) return { url: d.backdrop, soft: false }
  if (item.hero) return { url: item.hero, soft: false }
  // A console game's screenshot, before its own art softened.
  if (d.backdrop) return { url: d.backdrop, soft: false, snap: true }
  if (item.wide) return { url: item.wide, soft: true }
  if (item.cover) return { url: item.cover, soft: true }
  return null
}

/** The facts under the name: year and genre, when it was last played, and for how long. */
export function factsOf(item: RecentItem): string[] {
  const facts: string[] = []
  if (item.year) facts.push(String(item.year))
  if (item.genre) facts.push(item.genre)
  facts.push(item.lastPlayed ? `Played ${formatDate(item.lastPlayed)}` : 'Unplayed')
  if (item.playtime) facts.push(formatPlaytime(item.playtime))
  return facts
}

/** The Shelf's line about the game: its console, year, genre, who made it, how many play (each where known), then when it was played and for how long. */
export function shelfFactsOf(item: RecentItem, consoleName?: string, d: SpotlightDetails = {}): string[] {
  const facts: string[] = consoleName ? [consoleName] : []
  if (item.year) facts.push(String(item.year))
  if (item.genre) facts.push(item.genre)
  if (d.developer) facts.push(d.developer)
  if (d.players) facts.push(playersOf(d.players))
  return [...facts, ...shelfPlayOf(item)]
}

/** ES-DE's players ("1", "1-4", "2"): "1 player", "1–4 players". */
function playersOf(players: string): string {
  const range = players.replace(/\s*-\s*/, '–')
  return `${range} ${range === '1' ? 'player' : 'players'}`
}

/** The Shelf's play line: when it was last played, and for how long. */
export function shelfPlayOf(item: RecentItem): string[] {
  const facts = [item.lastPlayed ? `Played ${formatDate(item.lastPlayed)}` : 'Unplayed']
  if (item.playtime) facts.push(formatPlaytime(item.playtime))
  return facts
}

/** A description cut to a synopsis: whole sentences up to about `max` characters (at least the first). */
export function synopsisOf(text: string | undefined, max = 300): string | undefined {
  if (!text) return undefined
  const flat = text.replace(/\s+/g, ' ').trim()
  const sentences = flat.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [flat]
  let out = ''
  for (const s of sentences) {
    if (out && (out + s).length > max) break
    out += s
  }
  return out.trim() || undefined
}
