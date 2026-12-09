import { describe, expect, it } from 'vitest'
import { backdropOf, factsOf, shelfFactsOf } from './spotlightParts'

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

  it('captions the Shelf with the console, when it was played and for how long', () => {
    expect(shelfFactsOf({ ...game, year: 1995, genre: 'RPG' }, 'SNES')).toEqual(['SNES', 'Unplayed'])
    expect(shelfFactsOf({ ...game, lastPlayed: '2026-11-01', playtime: 90 })).toHaveLength(2)
  })

  it('lists year, genre, when it was played and for how long', () => {
    expect(factsOf({ ...game, year: 1995, genre: 'RPG' })).toEqual(['1995', 'RPG', 'Unplayed'])
    expect(factsOf({ ...game, lastPlayed: '2026-11-01', playtime: 90 }).slice(1)).toHaveLength(1)
  })
})
