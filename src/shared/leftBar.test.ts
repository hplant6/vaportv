import { describe, expect, it } from 'vitest'
import { hasSideBar } from './tabs'
import { arcadeListHidden } from './arcade'

describe('left bar', () => {
  it('goes on every tab with games', () => {
    expect(hasSideBar('switch')).toBe(true)
    expect(hasSideBar('neogeo')).toBe(true)
    expect(hasSideBar('steam')).toBe(true)
    expect(hasSideBar('arcade')).toBe(true)
    expect(hasSideBar('home')).toBe(false)
    expect(hasSideBar('apps')).toBe(false)
  })
})

describe('arcade systems', () => {
  it('reads an old CPS switch as all three boards', () => {
    expect(['cps1', 'cps2', 'cps3', 'naomi'].map((id) => arcadeListHidden(['cps'], id as never))).toEqual([true, true, true, false])
  })
})
