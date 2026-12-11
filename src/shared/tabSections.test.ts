import { describe, expect, it } from 'vitest'
import { listOrder, moveSection, normalize, resolveSections, setHidden, setStyle, type TabSection } from './tabSections'

const lists = ['all', 'recent', 'favorites', 'playlist:p1']

describe('a tab’s sections', () => {
  it('start from the tab’s old layout: an old Spotlight as a carousel on top, a grid at the bottom', () => {
    expect(resolveSections(lists, undefined, 'spotlight').map((s) => `${s.id}:${s.style}`)).toEqual([
      'all:carousel',
      'recent:carousel',
      'favorites:carousel',
      'playlist:p1:carousel'
    ])
    expect(resolveSections(lists, undefined, 'rows').map((s) => `${s.id}:${s.style}`)).toEqual([
      'recent:carousel',
      'favorites:carousel',
      'playlist:p1:carousel',
      'all:posters'
    ])
    expect(resolveSections(lists, undefined, 'grid').at(-1)).toEqual({ id: 'all', style: 'wide' })
  })

  it('start a game tab with All games as a wide grid under carousels', () => {
    expect(resolveSections(lists, undefined, 'rows', new Set(), 'wide').map((s) => `${s.id}:${s.style}`)).toEqual([
      'recent:carousel',
      'favorites:carousel',
      'playlist:p1:carousel',
      'all:wide'
    ])
  })

  it('keep the saved order, drop lists that are gone and add new ones as carousels above the grid', () => {
    const saved: TabSection[] = [
      { id: 'favorites', style: 'spotlight' as unknown as TabSection['style'] }, // saved before Spotlight was removed
      { id: 'playlist:gone', style: 'carousel' },
      { id: 'recent', style: 'carousel', hidden: true },
      { id: 'all', style: 'wide' }
    ]
    expect(resolveSections(lists, saved, 'rows')).toEqual([
      { id: 'favorites', style: 'carousel' },
      { id: 'recent', style: 'carousel', hidden: true },
      { id: 'playlist:p1', style: 'carousel' },
      { id: 'all', style: 'wide' }
    ])
  })

  it('have one grid at most, always last', () => {
    expect(
      normalize([
        { id: 'a', style: 'posters' },
        { id: 'b', style: 'carousel' },
        { id: 'c', style: 'wide' }
      ])
    ).toEqual([
      { id: 'b', style: 'carousel' },
      { id: 'c', style: 'carousel' },
      { id: 'a', style: 'posters' }
    ])
  })

  it('give a new grid the bottom, and the old grid becomes a carousel', () => {
    const sections = resolveSections(lists, undefined, 'rows')
    const next = setStyle(sections, 'recent', 'wide')
    expect(next.at(-1)).toEqual({ id: 'recent', style: 'wide' })
    expect(next.find((s) => s.id === 'all')?.style).toBe('carousel')
  })

  it('move up and down, but not past the grid', () => {
    const sections = resolveSections(lists, undefined, 'rows')
    expect(moveSection(sections, 'favorites', -1).map((s) => s.id)).toEqual(['favorites', 'recent', 'playlist:p1', 'all'])
    expect(moveSection(sections, 'playlist:p1', 1)).toBe(sections)
    expect(moveSection(sections, 'recent', -1)).toBe(sections)
  })

  it('keep playlists made in pistonTV after everything else, however they were saved', () => {
    const saved: TabSection[] = [
      { id: 'playlist:p1', style: 'carousel' },
      { id: 'row:steam-rpg', style: 'carousel' },
      { id: 'recent', style: 'carousel' },
      { id: 'all', style: 'posters' }
    ]
    // pistonTV's own lists, then what the tab brings in (a Steam collection), then playlists; the grid last.
    expect(resolveSections([...lists, 'row:steam-rpg'], saved, 'rows').map((s) => s.id)).toEqual(['recent', 'favorites', 'row:steam-rpg', 'playlist:p1', 'all'])
  })

  it('move only within their group: never a playlist above the library, nor the library below a playlist', () => {
    const sections = resolveSections(lists, [{ id: 'recent', style: 'carousel' }, { id: 'favorites', style: 'carousel' }, { id: 'playlist:p1', style: 'carousel' }, { id: 'all', style: 'posters' }], 'rows')
    expect(moveSection(sections, 'playlist:p1', -1)).toBe(sections)
    expect(moveSection(sections, 'favorites', 1)).toBe(sections)
    expect(moveSection(sections, 'favorites', -1).map((s) => s.id)).toEqual(['favorites', 'recent', 'playlist:p1', 'all'])
  })

  it('list in the bar each group together, the grid at the end of its own group', () => {
    const sections = resolveSections(lists, undefined, 'rows')
    expect(sections.map((s) => s.id)).toEqual(['recent', 'favorites', 'playlist:p1', 'all'])
    expect(listOrder(sections).map((s) => s.id)).toEqual(['recent', 'favorites', 'all', 'playlist:p1'])
    const playlistGrid = setStyle(sections, 'playlist:p1', 'wide')
    expect(listOrder(playlistGrid).map((s) => s.id)).toEqual(['recent', 'favorites', 'all', 'playlist:p1'])
  })

  it('count Music’s one Playlists section with the playlists, after the library', () => {
    const music = ['recent-played', 'playlists', 'albums', 'artists']
    expect(resolveSections(music, [{ id: 'playlists', style: 'carousel' }, { id: 'artists', style: 'carousel' }], 'rows').map((s) => s.id)).toEqual(['artists', 'recent-played', 'albums', 'playlists'])
  })

  it('keep at least one showing', () => {
    let sections: TabSection[] | null = [
      { id: 'all', style: 'carousel' },
      { id: 'recent', style: 'carousel' }
    ]
    sections = setHidden(sections, 'recent', true)
    expect(sections?.find((s) => s.id === 'recent')?.hidden).toBe(true)
    expect(setHidden(sections!, 'all', true)).toBeNull()
  })
})

describe('lists that start hidden', () => {
  it('come in hidden only until the sections are saved', () => {
    const start = new Set(['row:cps2'])
    const fresh = resolveSections(['all', 'row:naomi', 'row:cps2'], undefined, 'rows', start)
    expect(fresh.find((s) => s.id === 'row:cps2')?.hidden).toBe(true)
    expect(fresh.find((s) => s.id === 'row:naomi')?.hidden).toBeUndefined()
    // New since the save: hidden. Saved shown: stays shown, whatever the old setting said.
    const saved = resolveSections(['all', 'row:naomi', 'row:cps2'], [{ id: 'all', style: 'carousel' }, { id: 'row:naomi', style: 'carousel' }], 'rows', new Set(['row:naomi', 'row:cps2']))
    expect(saved.find((s) => s.id === 'row:naomi')?.hidden).toBeUndefined()
    expect(saved.find((s) => s.id === 'row:cps2')?.hidden).toBe(true)
  })
})
