import { describe, expect, it } from 'vitest'
import { nextTarget, type Box } from './spatialNav'

const view: Box = { x: 0, y: 0, w: 1280, h: 720 }
const box = (x: number, y: number, w = 100, h = 30): Box => ({ x, y, w, h })

describe('nextTarget', () => {
  it('starts at the first thing on screen, reading order', () => {
    const boxes = [box(500, 300), box(400, 100), box(100, 110), box(100, 900)]
    // 400,100 and 100,110 are one line: the left one first.
    expect(nextTarget(boxes, null, 'down', view)).toBe(2)
  })

  it('goes down a column rather than sideways', () => {
    const from = box(100, 100)
    const boxes = [from, box(700, 140), box(100, 200), box(100, 300)]
    expect(nextTarget(boxes, from, 'down', view)).toBe(2)
  })

  it('goes across a row', () => {
    const from = box(100, 100)
    const boxes = [from, box(300, 100), box(500, 100), box(300, 400)]
    expect(nextTarget(boxes, from, 'right', view)).toBe(1)
    expect(nextTarget(boxes, boxes[1], 'left', view)).toBe(0)
  })

  it('takes the link in line just past the edge over one far to the side', () => {
    const from = box(100, 650)
    const boxes = [from, box(100, 740), box(1100, 690)]
    expect(nextTarget(boxes, from, 'down', view)).toBe(1)
  })

  it('finds nothing when nothing lies that way', () => {
    const from = box(100, 100)
    expect(nextTarget([from, box(100, 300)], from, 'up', view)).toBeNull()
    expect(nextTarget([], null, 'down', view)).toBeNull()
  })

  it('moves out of a big box to what is below it', () => {
    const from = box(0, 0, 1280, 400)
    const boxes = [from, box(100, 50), box(100, 450)]
    expect(nextTarget(boxes, from, 'down', view)).toBe(2)
  })
})
