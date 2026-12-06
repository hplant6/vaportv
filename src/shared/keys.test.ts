import { describe, expect, it } from 'vitest'
import { assignKey, DEFAULT_KEYS, KEY_TARGETS, keyName, resolveKeys, targetForKey } from './controls'

describe('keyboard keys', () => {
  it('defaults keep the keys pistonTV always had', () => {
    const keys = resolveKeys(undefined)
    expect(targetForKey(keys, 'Enter')).toBe('select')
    expect(targetForKey(keys, 'Escape')).toBe('back')
    expect(targetForKey(keys, 'F')).toBe('favorite')
    expect(targetForKey(keys, 'PageDown')).toBe('nextTab')
    expect(targetForKey(keys, 'ContextMenu')).toBe('settings')
  })

  it('drops reserved keys and a key saved twice', () => {
    const keys = resolveKeys({ favorite: 'ArrowUp', playlist: 'F5', musicBar: 'n', voiceSearch: 'N' })
    expect(keys.favorite).toBe(DEFAULT_KEYS.favorite)
    expect(keys.playlist).toBe(DEFAULT_KEYS.playlist)
    // Voice search is listed before the music controls, so it keeps the key.
    expect(keys.voiceSearch).toBe('n')
    expect(keys.musicBar).toBe('')
    // A key saved for Next song goes to the music controls.
    expect(resolveKeys({ nextSong: 'm' }).musicBar).toBe('m')
  })

  it('a taken key swaps, and a key can be cleared', () => {
    const swapped = assignKey(DEFAULT_KEYS, 'favorite', 'Enter')
    expect(swapped.favorite).toBe('Enter')
    expect(swapped.select).toBe('f')
    const cleared = assignKey(DEFAULT_KEYS, 'favorite', '')
    expect(cleared.favorite).toBe('')
    expect(targetForKey(cleared, 'f')).toBeUndefined()
    const unique = KEY_TARGETS.map((id) => swapped[id]).filter(Boolean)
    expect(new Set(unique).size).toBe(unique.length)
  })

  it('names keys for Settings', () => {
    expect(keyName(' ')).toBe('Space')
    expect(keyName('q')).toBe('Q')
    expect(keyName('')).toBe('')
  })
})
