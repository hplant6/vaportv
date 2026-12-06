import { describe, expect, it } from 'vitest'
import { artProgress, startArtJob } from './artProgress'

describe('artProgress', () => {
  it('adds up the jobs running, and shows nothing once they end', () => {
    const snes = startArtJob('snes', 'SNES', 10)
    const n64 = startArtJob('n64', 'N64', 5)
    snes.tick()
    snes.tick()
    n64.tick()
    expect(artProgress()).toEqual({ active: true, done: 3, total: 15, label: 'N64' })
    snes.end()
    // SNES's count stays in until everything's done: the bar doesn't go backwards.
    expect(artProgress()).toMatchObject({ active: true, done: 3, total: 15 })
    n64.end()
    expect(artProgress()).toEqual({ active: false, done: 0, total: 0, label: '' })
  })

  it("doesn't show a job with nothing to get", () => {
    const job = startArtJob('gba', 'GBA', 0)
    expect(artProgress().active).toBe(false)
    job.end()
  })

  it('grows a job as more is queued (artist photos)', () => {
    const job = startArtJob('artists', 'Artist photos', 0)
    job.add(3)
    expect(artProgress()).toMatchObject({ active: true, total: 3 })
    job.end()
  })
})
