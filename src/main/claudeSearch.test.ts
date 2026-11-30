import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '/nowhere', getPath: () => '/tmp' }, protocol: {}, net: {} }))

const { readPicks, searchMessage } = await import('./claudeSearch')

describe('readPicks', () => {
  it('reads the picks and whether to start the first', () => {
    expect(readPicks('{"picks":[4,2],"start":true}', 10)).toEqual({ picks: [4, 2], start: true })
    expect(readPicks('{"picks":[4],"start":false}', 10)).toEqual({ picks: [4], start: false })
  })

  it('finds the JSON inside a fence or words', () => {
    expect(readPicks('Here you go:\n```json\n{"picks": [1]}\n```', 5)).toEqual({ picks: [1], start: false })
  })

  it('drops lines that are not in the library, repeats and non-numbers', () => {
    expect(readPicks('{"picks":[3,3,"2",99,-1,1.5],"start":true}', 5)).toEqual({ picks: [3, 2], start: true })
  })

  it('never starts with nothing picked, and gives up on a reply that is not JSON', () => {
    expect(readPicks('{"picks":[],"start":true}', 5)).toEqual({ picks: [], start: false })
    expect(readPicks('Sorry, I am not sure.', 5)).toBeNull()
    expect(readPicks('{"start":true}', 5)).toBeNull()
  })

  it('reads a playlist: its name, its picks, never started', () => {
    expect(readPicks('{"picks":[2,0],"start":true,"playlist":"Co-op Night"}', 5)).toEqual({ picks: [2, 0], start: false, playlist: 'Co-op Night' })
    expect(readPicks('{"picks":[1],"start":false,"playlist":"\\"Movie Night\\""}', 5)).toEqual({ picks: [1], start: false, playlist: 'Movie Night' })
  })

  it('reads no playlist when it is null or blank', () => {
    expect(readPicks('{"picks":[1],"start":false,"playlist":null}', 5)).toEqual({ picks: [1], start: false })
    expect(readPicks('{"picks":[1],"start":true,"playlist":"  "}', 5)).toEqual({ picks: [1], start: true })
  })

  it('reads a change to one of their playlists, only one that was sent', () => {
    expect(readPicks('{"picks":[7],"start":true,"change":{"playlist":1,"add":true}}', 10, 2)).toEqual({ picks: [7], start: false, change: { playlist: 1, add: true } })
    expect(readPicks('{"picks":[7],"change":{"playlist":0,"add":false}}', 10, 2)).toEqual({ picks: [7], start: false, change: { playlist: 0, add: false } })
    // A playlist number that wasn't sent, or nothing picked: no change.
    expect(readPicks('{"picks":[7],"start":false,"change":{"playlist":5,"add":true}}', 10, 2)).toEqual({ picks: [7], start: false })
    expect(readPicks('{"picks":[],"change":{"playlist":0,"add":true}}', 10, 2)).toEqual({ picks: [], start: false })
  })

  it('reads one of their playlists to show', () => {
    expect(readPicks('{"picks":[],"start":false,"open":1}', 10, 2)).toEqual({ picks: [], start: false, open: 1 })
    expect(readPicks('{"picks":[],"start":false,"open":3}', 10, 2)).toEqual({ picks: [], start: false })
  })
})

describe('searchMessage', () => {
  it('is what was heard alone, or with their playlists and the selected line', () => {
    expect(searchMessage(' play halo ')).toBe('play halo')
    expect(searchMessage('add this to co-op night', { playlists: ['Co-op Night', 'Racing'], selected: 14 })).toBe(
      'add this to co-op night\n\nTheir playlists:\n0 Co-op Night\n1 Racing\n\nSelected: line 14'
    )
  })
})
