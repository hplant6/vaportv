import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSteamDeck } from './device'

describe('isSteamDeck', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('can be told either way', () => {
    vi.stubEnv('STEAMTV_DEVICE', 'deck')
    expect(isSteamDeck()).toBe(true)
    vi.stubEnv('STEAMTV_DEVICE', 'desktop')
    expect(isSteamDeck()).toBe(false)
  })
})
