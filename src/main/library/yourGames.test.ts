import { describe, expect, it } from 'vitest'
import type { RecentItem } from '../../shared/types'
import { orderYourGames, takeTurns } from './recents'

const game = (platform: string, title: string): { platform: string; title: string } => ({ platform, title })
const item = (id: string, title: string, art = true): RecentItem => ({ id, title, platform: id.split(':')[0], ...(art ? { cover: `/${id}.jpg` } : {}) })

describe('takeTurns', () => {
  it("takes one of each console in turn, so a big one doesn't crowd out the rest", () => {
    const games = [...['Zelda', 'Mario', 'Metroid', 'F-Zero'].map((t) => game('snes', t)), game('n64', 'Star Fox 64'), game('gba', 'Advance Wars')]
    expect(takeTurns(games, 5).map((g) => g.title)).toEqual(['Advance Wars', 'F-Zero', 'Star Fox 64', 'Mario', 'Metroid'])
  })

  it('stops when there are no more', () => {
    expect(takeTurns([game('nes', 'Tetris')], 20)).toHaveLength(1)
    expect(takeTurns([], 20)).toEqual([])
  })
})

describe('orderYourGames', () => {
  it("puts games with art first, Steam's before the consoles', then A–Z", () => {
    const steam = [item('steam:2', 'Portal 2'), item('steam:1', 'Celeste', false), item('steam:3', 'Hades')]
    const consoles = [item('snes:1', 'F-Zero'), item('n64:1', 'Star Fox 64', false)]
    expect(orderYourGames(steam, consoles).map((g) => g.title)).toEqual(['Hades', 'Portal 2', 'F-Zero', 'Celeste', 'Star Fox 64'])
  })

  it('puts the last played first, before the never played', () => {
    const steam = [item('steam:1', 'Celeste'), { ...item('steam:2', 'Portal 2'), lastPlayed: '2026-08-01' }]
    const consoles = [{ ...item('snes:1', 'F-Zero'), lastPlayed: '2026-10-02' }]
    expect(orderYourGames(steam, consoles).map((g) => g.title)).toEqual(['F-Zero', 'Portal 2', 'Celeste'])
  })

  it('keeps to the limit', () => {
    const steam = Array.from({ length: 30 }, (_, i) => item(`steam:${i}`, `Game ${String(i).padStart(2, '0')}`))
    expect(orderYourGames(steam, [], 20)).toHaveLength(20)
  })
})
