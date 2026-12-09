import { describe, expect, it } from 'vitest'
import { SLATE_DEFAULT, SLATE_STYLES, slateOptions, styleFor, THEME_CHOICES, THEME_OPTION_KEYS, THEME_STYLES } from './theme'

describe('theme options', () => {
  it('names each starting point from its own options', () => {
    for (const style of THEME_STYLES) expect(styleFor(SLATE_STYLES[style])).toBe(style)
  })

  it('is Custom once any one option is changed', () => {
    expect(styleFor({ ...SLATE_STYLES.glass, accent: 'rose' })).toBe('custom')
  })

  it('offers every starting point value as a choice', () => {
    for (const style of THEME_STYLES)
      for (const key of THEME_OPTION_KEYS) expect(THEME_CHOICES[key] as readonly unknown[]).toContain(SLATE_STYLES[style][key])
  })

  it('fills in what was never saved, and drops what is no longer offered', () => {
    expect(slateOptions(undefined)).toEqual(SLATE_DEFAULT)
    const saved = slateOptions({ accent: 'mint', font: 'comic' as never, tilt: 'yes' as never })
    expect(saved.accent).toBe('mint')
    expect(saved.font).toBe(SLATE_DEFAULT.font)
    expect(saved.tilt).toBe(SLATE_DEFAULT.tilt)
  })
})
