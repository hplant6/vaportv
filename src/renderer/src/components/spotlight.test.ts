import { describe, expect, it } from 'vitest'
import { backdropOf, factsOf, shelfFactsOf, shelfPlayOf, synopsisOf } from './spotlightParts'

const game = { id: 'snes:1', title: 'Chrono Trigger', platform: 'snes' }

describe('Spotlight', () => {
  it('prefers a hero banner, then the card’s own art softened', () => {
    expect(backdropOf({ ...game, hero: 'h', wide: 'w', cover: 'c' }, { backdrop: 'b' })).toEqual({ url: 'b', soft: false })
    expect(backdropOf({ ...game, hero: 'h', wide: 'w' }, {})).toEqual({ url: 'h', soft: false })
    expect(backdropOf({ ...game, wide: 'w', cover: 'c' }, {})).toEqual({ url: 'w', soft: true })
    expect(backdropOf({ ...game, cover: 'c' }, {})).toEqual({ url: 'c', soft: true })
    expect(backdropOf(game, {})).toBeNull()
  })

  it('puts a console game’s screenshot after its hero but before its own art softened', () => {
    const snap = { backdrop: 's', snap: true }
    expect(backdropOf({ ...game, hero: 'h', cover: 'c' }, snap)).toEqual({ url: 'h', soft: false })
    expect(backdropOf({ ...game, wide: 'w', cover: 'c' }, snap)).toEqual({ url: 's', soft: false, snap: true })
  })

  it('captions the Shelf with what ES-DE knows, then when it was played (no rating)', () => {
    expect(shelfFactsOf({ ...game, year: 1995, genre: 'RPG' }, 'SNES', { developer: 'Square', players: '1-2', rating: 0.9 })).toEqual(['SNES', '1995', 'RPG', 'Square', '1–2 players', 'Unplayed'])
    expect(shelfFactsOf(game, undefined, { players: '1' })).toEqual(['1 player', 'Unplayed'])
    expect(shelfPlayOf(game)).toEqual(['Unplayed'])
    expect(shelfPlayOf({ ...game, lastPlayed: '2026-11-01', playtime: 90 })).toHaveLength(2)
  })

  it('fills the Shelf with the kind picked, else the art', () => {
    const d = { screenshot: 's', video: 'v' }
    expect(backdropOf({ ...game, hero: 'h', cover: 'c' }, d, 'screenshot')).toEqual({ url: 's', soft: false, snap: true })
    expect(backdropOf({ ...game, hero: 'h', cover: 'c' }, d, 'cover')).toEqual({ url: 'c', soft: true, poster: true })
    expect(backdropOf({ ...game, hero: 'h' }, {}, 'screenshot')).toEqual({ url: 'h', soft: false })
    expect(backdropOf({ ...game, hero: 'h' }, d, 'video')).toEqual({ url: 'h', soft: false })
  })

  it('cuts a description to whole sentences', () => {
    const text = 'One sentence here. Two sentences here!  Three is a much longer sentence that goes past the limit.'
    expect(synopsisOf(text, 40)).toBe('One sentence here. Two sentences here!')
    expect(synopsisOf('A single very long sentence with no stop', 10)).toBe('A single very long sentence with no stop')
    expect(synopsisOf(undefined)).toBeUndefined()
  })

  it('lists year, genre, when it was played and for how long', () => {
    expect(factsOf({ ...game, year: 1995, genre: 'RPG' })).toEqual(['1995', 'RPG', 'Unplayed'])
    expect(factsOf({ ...game, lastPlayed: '2026-11-01', playtime: 90 }).slice(1)).toHaveLength(1)
  })
})
