import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {}, ipcMain: {}, session: {} }))

const { isWebUrl, noteVisitIn, plainUserAgent } = await import('./browser')

describe('browser', () => {
  it('only loads web addresses', () => {
    expect(isWebUrl('https://example.com')).toBe(true)
    expect(isWebUrl('http://192.168.1.38:8096/web')).toBe(true)
    expect(isWebUrl('about:blank')).toBe(true)
    expect(isWebUrl('file:///etc/passwd')).toBe(false)
    expect(isWebUrl('steamtv-media://x')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
  })

  it("hides Electron and pistonTV from the user agent", () => {
    const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) steamtv/0.18.0 Chrome/146.0.0.0 Electron/44.10.0 Safari/537.36'
    expect(plainUserAgent(ua)).toBe('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36')
  })

  it('keeps recent sites newest first, once each', () => {
    let recent = noteVisitIn([], { url: 'https://a.com/', title: 'A', at: 1 })
    recent = noteVisitIn(recent, { url: 'https://b.com/', title: 'B', at: 2 })
    recent = noteVisitIn(recent, { url: 'https://a.com/', title: 'A again', at: 3 })
    expect(recent.map((v) => v.title)).toEqual(['A again', 'B'])
    expect(noteVisitIn(recent, { url: 'about:blank', title: '', at: 4 })).toBe(recent)
    for (let i = 0; i < 40; i++) recent = noteVisitIn(recent, { url: `https://s${i}.com/`, title: '', at: i })
    expect(recent).toHaveLength(24)
  })
})
