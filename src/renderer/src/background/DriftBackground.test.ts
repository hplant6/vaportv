import { describe, expect, it } from 'vitest'
import { lapPoint } from './DriftBackground'

describe('Gradient Drift lap', () => {
  const W = 1920
  const H = 1080
  it('starts at the middle of the top edge and comes back to it', () => {
    expect(lapPoint(W, H, 0)).toEqual({ x: 0, y: -540 })
    const end = lapPoint(W, H, 0.999999)
    expect(end.x).toBeCloseTo(0, 0)
    expect(end.y).toBeCloseTo(-540, 0)
  })
  it('reaches the right, bottom and left edges a quarter, half and three quarters round', () => {
    expect(lapPoint(W, H, 0.25).x).toBeCloseTo(960, 0)
    const bottom = lapPoint(W, H, 0.5)
    expect(bottom.x).toBeCloseTo(0, 0)
    expect(bottom.y).toBeCloseTo(540, 0)
    expect(lapPoint(W, H, 0.75).x).toBeCloseTo(-960, 0)
  })
  it('moves at an even speed, with no jumps', () => {
    let prev = lapPoint(W, H, 0)
    const steps = 2000
    const gaps: number[] = []
    for (let i = 1; i <= steps; i++) {
      const p = lapPoint(W, H, i / steps)
      gaps.push(Math.hypot(p.x - prev.x, p.y - prev.y))
      prev = p
    }
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01)
  })
})
