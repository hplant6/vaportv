import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicTags } from '../../../shared/types'

// The one music player, against a stand-in audio element and window: background music at the
// start, what you play taking over, background music carrying on where it was afterwards,
// Stop, holds and the volume.

class FakeAudio extends EventTarget {
  paused = true
  currentTime = 0
  duration = 200
  volume = 1
  crossOrigin = ''
  preload = ''
  readyState = 4
  networkState = 1
  error = null
  private attrs = new Map<string, string>()
  get src(): string {
    return this.attrs.get('src') ?? ''
  }
  set src(url: string) {
    this.attrs.set('src', url)
    this.currentTime = 0
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name)
  }
  load(): void {}
  play(): Promise<void> {
    this.paused = false
    this.dispatchEvent(new Event('playing'))
    return Promise.resolve()
  }
  pause(): void {
    if (this.paused) return
    this.paused = true
    this.dispatchEvent(new Event('pause'))
  }
  end(): void {
    this.paused = true
    this.dispatchEvent(new Event('ended'))
  }
}

let element: FakeAudio
let front = true
const frontListeners = new Set<(f: boolean) => void>()
let resolveIntro: () => void = () => {}

vi.mock('../components/Intro', () => ({ introDone: new Promise<void>((r) => (resolveIntro = r)) }))
vi.mock('../components/MusicPreview', () => ({ MUSIC_HOLD_EVENT: 'steamtv:music-hold' }))
vi.mock('../front', () => ({
  isFront: () => front,
  onFrontChange: (l: (f: boolean) => void) => (frontListeners.add(l), () => frontListeners.delete(l))
}))
vi.mock('../diagnostics', () => ({ registerDiagnostics: () => () => {} }))
vi.mock('../trail', () => ({ trail: () => {} }))
vi.mock('../soundHold', () => ({ heldFactor: () => 1, SOUND_HOLD_EVENT: 'steamtv:sound-hold' }))
vi.mock('./soundOff', () => ({ isSoundOff: () => false, SOUND_TOGGLED_EVENT: 'steamtv:sound-toggled' }))

const song = (name: string): MusicTags => ({ path: `/music/${name}.flac`, title: name, url: `file:///${name}`, loudness: -16 })
const BACKGROUND = ['bg1', 'bg2', 'bg3']

async function settle(ms = 2000): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve()
  await vi.advanceTimersByTimeAsync(ms)
}

async function freshPlayer() {
  vi.resetModules()
  const win = new EventTarget() as EventTarget & { steamtv: unknown }
  win.steamtv = {
    getSettings: () => Promise.resolve({ musicLevel: 50 }),
    getMusic: () => Promise.resolve({ music: { files: BACKGROUND.map((n) => `/music/${n}.flac`), shuffle: false } }),
    music: {
      songs: (paths: string[]) => Promise.resolve(paths.map((p) => song(p.replace('/music/', '').replace('.flac', '')))),
      loudness: () => Promise.resolve(null)
    },
    setMusicLevel: vi.fn(() => Promise.resolve()),
    openFile: (p: string) => Promise.resolve(`file://${p}`),
    onResume: () => () => {}
  }
  vi.stubGlobal('window', win)
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        element = new FakeAudio()
        return element
      }
    }
  )
  const player = await import('./player')
  player.startMusic()
  await settle()
  resolveIntro()
  await settle()
  return { player, win }
}

beforeEach(() => {
  vi.useFakeTimers()
  front = true
  frontListeners.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the one music player', () => {
  it('plays background music from the start, at the level', async () => {
    const { player } = await freshPlayer()
    const s = player.playerState()
    expect(s.background).toBe(true)
    expect(player.current()?.title).toBe('bg1')
    expect(element.paused).toBe(false)
    expect(s.level).toBe(50)
    // Level 50 (gain 0.5) × an evened-out song (1) × faded in (1).
    expect(element.volume).toBeCloseTo(0.5, 2)
  })

  it('what you play takes over, and background music carries on where it was after it ends', async () => {
    const { player } = await freshPlayer()
    element.currentTime = 42
    player.playQueue([song('a1'), song('a2')])
    await settle()
    expect(player.playerState().background).toBe(false)
    expect(player.current()?.title).toBe('a1')
    expect(element.paused).toBe(false)
    expect(element.volume).toBeCloseTo(0.5, 2)

    element.end()
    await settle()
    expect(player.current()?.title).toBe('a2')
    element.end()
    await settle()
    const s = player.playerState()
    expect(s.background).toBe(true)
    expect(player.current()?.title).toBe('bg1')
    expect(element.currentTime).toBe(42)
    expect(element.paused).toBe(false)
  })

  it('Stop over what you play goes back to background music; over background music it pauses until played', async () => {
    const { player } = await freshPlayer()
    player.playQueue([song('a1')])
    await settle()
    player.stopMusic()
    await settle()
    expect(player.playerState().background).toBe(true)
    expect(element.paused).toBe(false)

    player.stopMusic()
    await settle(5000)
    expect(element.paused).toBe(true)
    // The watch doesn't start it again.
    await settle(10_000)
    expect(element.paused).toBe(true)
    player.toggle()
    await settle()
    expect(element.paused).toBe(false)
  })

  it('fades out behind a game and back in on return', async () => {
    const { player } = await freshPlayer()
    front = false
    for (const l of frontListeners) l(false)
    await settle()
    expect(element.paused).toBe(true)
    front = true
    for (const l of frontListeners) l(true)
    await settle()
    expect(element.paused).toBe(false)
    expect(player.playerState().playing).toBe(true)
  })

  it('a hold pauses whatever plays until let go; its own hold on the ambience does not', async () => {
    const { player, win } = await freshPlayer()
    player.playQueue([song('a1')])
    await settle()
    // Playing a queue held the ambience, and the player itself carries on.
    expect(element.paused).toBe(false)
    win.dispatchEvent(new CustomEvent('steamtv:music-hold', { detail: true }))
    await settle()
    expect(element.paused).toBe(true)
    win.dispatchEvent(new CustomEvent('steamtv:music-hold', { detail: false }))
    await settle()
    expect(element.paused).toBe(false)
  })

  it('background music goes round; Next at the end of what you play does not leave it', async () => {
    const { player } = await freshPlayer()
    await player.next()
    await settle()
    await player.next()
    await settle()
    expect(player.current()?.title).toBe('bg3')
    await player.next()
    await settle()
    expect(player.current()?.title).toBe('bg1')
  })

  it('a manual Next names the new song at once', async () => {
    const { player } = await freshPlayer()
    void player.next()
    expect(player.current()?.title).toBe('bg2')
  })

  it('the volume is heard at once and saved when it settles', async () => {
    const { player, win } = await freshPlayer()
    player.setMusicLevel(100)
    expect(element.volume).toBe(1)
    player.setMusicLevel(30)
    expect(element.volume).toBeCloseTo(0.18, 2)
    await settle(1000)
    const steamtv = (win as unknown as { steamtv: { setMusicLevel: ReturnType<typeof vi.fn> } }).steamtv
    expect(steamtv.setMusicLevel).toHaveBeenCalledTimes(1)
    expect(steamtv.setMusicLevel).toHaveBeenCalledWith(30)
  })
})
