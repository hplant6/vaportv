import type { RecentItem, SpotlightDetails } from '../../../shared/types'
import { formatDate, formatPlaytime } from './cardText'

// The Shelf's choices that don't need the screen: which picture, which facts, how much of the description.

/** The picture behind it all, and whether it's a small one stretched (softened so it doesn't look it). */
export function backdropOf(item: RecentItem, d: SpotlightDetails): { url: string; soft: boolean; snap?: boolean } | null {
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

/** The Shelf's line about the game: its console, year, genre, who made it, how many play, its rating (each where known). */
export function shelfFactsOf(item: RecentItem, consoleName?: string, d: SpotlightDetails = {}): string[] {
  const facts: string[] = consoleName ? [consoleName] : []
  if (item.year) facts.push(String(item.year))
  if (item.genre) facts.push(item.genre)
  if (d.developer) facts.push(d.developer)
  if (d.players) facts.push(playersOf(d.players))
  if (d.rating) facts.push(`★ ${Math.round(d.rating * 50) / 10}`)
  return facts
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
