import { describe, expect, it } from 'vitest'
import { clampLevel, LEVEL_FROM_VOLUME, levelGain, loudnessGain } from './musicLevel'

describe('levelGain', () => {
  it('matches the old background volumes', () => {
    expect(levelGain(LEVEL_FROM_VOLUME.low)).toBeCloseTo(0.245, 2)
    expect(levelGain(LEVEL_FROM_VOLUME.medium)).toBe(0.5)
    expect(levelGain(LEVEL_FROM_VOLUME.high)).toBeCloseTo(0.898, 2)
  })
  it('runs from silence to twice', () => {
    expect(levelGain(0)).toBe(0)
    expect(levelGain(100)).toBe(2)
    expect(levelGain(250)).toBe(2)
    expect(levelGain(-3)).toBe(0)
  })
  it('clamps levels', () => {
    expect(clampLevel(52.4)).toBe(52)
    expect(clampLevel(Number.NaN)).toBe(50)
  })
})

describe('loudnessGain', () => {
  it('evens songs out to -16 LUFS', () => {
    expect(loudnessGain(-16)).toBe(1)
    expect(loudnessGain(-10)).toBeCloseTo(0.501, 2)
    expect(loudnessGain(-60)).toBe(2)
  })
})
