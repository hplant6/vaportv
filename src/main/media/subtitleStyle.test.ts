import { describe, expect, it } from 'vitest'
import { handle, initialState, menuColumns, menuRows, type PlayerState } from './playerUi'
import { renderOsd } from './playerOsd'
import { DEFAULT_SUBTITLE_STYLE, SUBTITLE_FONTS, subtitleProperties, subtitleStyleOf } from './subtitleStyle'

const fonts = { display: 'Tilt Warp', body: 'Bricolage Grotesque 96pt ExtraBold', bodyBold: 'Bricolage Grotesque 96pt ExtraBold ExtraBold' }

function withSubtitles(over: Partial<PlayerState> = {}): PlayerState {
  return {
    ...initialState('Bugonia', '2025', 0),
    loading: false,
    duration: 7200,
    audio: [{ id: 1, name: 'English' }],
    subtitles: [{ id: 1, name: 'English' }],
    sid: 1,
    ...over
  }
}

describe('subtitle style', () => {
  it('has a Style column only when there are subtitles to style', () => {
    expect(menuColumns(withSubtitles())).toEqual(['audio', 'subtitles', 'style'])
    expect(menuColumns(withSubtitles({ subtitles: [], audio: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }] }))).toEqual(['audio', 'subtitles'])
  })

  it('lists the fonts, then the backgrounds, the current ones ticked', () => {
    const rows = menuRows(withSubtitles(), 'style')
    expect(rows.map((r) => r.name)).toEqual([...SUBTITLE_FONTS.map((f) => f.name), 'Black bar', 'Shadow', 'Outline only'])
    expect(rows.filter((r) => r.checked).map((r) => r.id)).toEqual(['font:theme', 'background:bar'])
    expect(rows.find((r) => r.id === 'background:bar')?.groupStart).toBe(true)
  })

  it('applies a pick at once and leaves the menu open', () => {
    let [state] = handle(withSubtitles(), 'tracks', 100)
    ;[state] = handle(state, 'right', 110)
    ;[state] = handle(state, 'right', 120)
    expect(state.menu?.column).toBe('style')
    ;[state] = handle(state, 'down', 130)
    const [picked, commands] = handle(state, 'select', 140)
    expect(picked.menu).not.toBeNull()
    expect(picked.subStyle.font).toBe(SUBTITLE_FONTS[1].id)
    expect(commands).toEqual([{ subtitleStyle: { ...DEFAULT_SUBTITLE_STYLE, font: SUBTITLE_FONTS[1].id } }])
    // The one already picked: nothing to do.
    expect(handle(picked, 'select', 150)[1]).toEqual([])
  })

  it('draws the Style column with the typography icon and each font in itself', () => {
    const [open] = handle(withSubtitles(), 'tracks', 100)
    const ass = renderOsd({ ...open, menu: { column: 'style', row: 0 } }, 100, fonts)
    expect(ass).toContain('Style')
    expect(ass).toContain('\\fnAtkinson Hyperlegible Next SemiBold')
  })

  it('pads the bar, and makes the shadow and the bar one choice', () => {
    const bar = Object.fromEntries(subtitleProperties({ font: 'theme', background: 'bar' }, 'Theme'))
    expect(bar['sub-border-style']).toBe('background-box')
    expect(Number(bar['sub-outline-size'])).toBeGreaterThan(1.65)
    expect(bar['sub-font']).toBe('Theme')
    const shadow = Object.fromEntries(subtitleProperties({ font: 'inter', background: 'shadow' }, 'Theme'))
    expect(shadow['sub-border-style']).toBe('outline-and-shadow')
    expect(Number(shadow['sub-shadow-offset'])).toBeGreaterThan(0)
    expect(shadow['sub-font']).toBe('Inter SemiBold')
  })

  it('falls back to the default for a style it no longer knows', () => {
    expect(subtitleStyleOf({ font: 'comic-sans', background: 'neon' as never })).toEqual(DEFAULT_SUBTITLE_STYLE)
    expect(subtitleStyleOf(undefined)).toEqual(DEFAULT_SUBTITLE_STYLE)
  })
})
