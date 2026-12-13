import { describe, expect, it } from 'vitest'
import { screenScraperDev, unscramble } from './screenscraperDev'

describe('ScreenScraper developer credentials', () => {
  it('undo the build’s XOR with its key', () => {
    const key = [7, 200, 13]
    const text = 'dev-id·ü'
    const bytes = [...Buffer.from(text, 'utf8')].map((b, i) => b ^ key[i % key.length])
    expect(unscramble(bytes, key)).toBe(text)
  })

  it('are absent outside a build that has them', () => {
    expect(screenScraperDev()).toBeNull()
  })
})
