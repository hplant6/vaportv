import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactElement } from 'react'
import type { MusicBar, MusicTags } from '../../../shared/types'
import { openNowPlaying } from '../music/nowPlaying'
import { current, next, playerState, previous, subscribe, toggle } from '../music/player'

// The bar's second row: the song playing on the left (under Home); on the right, how far into it
// you are, then Previous, Stop (Play when stopped), Next and Now playing (the full-screen player
// with its visualizer, for background music too: a screensaver) as icons in a pill sitting
// between the bar's two lines (ending under More), which the cursor moves between. Whatever's
// playing, background music or what you picked: it's all the one player (music/player.ts).
//
// When it shows is Settings → Music & sounds: 'auto' drops it down for a few seconds as each
// song starts, and while the cursor's on its buttons (Down from the bar); 'always' keeps it
// down while music plays; 'off' never shows it.

/** How long the row stays down after a song starts (auto). */
const PEEK_MS = 3000

/** Settings fires this after changing when the row shows. */
export const MUSIC_BAR_EVENT = 'steamtv:music-bar'

/** The row's buttons: Down from the bar steps to the nearest. */
export const NOW_PLAYING_BUTTON = 'nav-now-button'

// ── When it shows: from Settings, shared by every screen's bar ──

let bar: MusicBar = 'auto'
const settingsListeners = new Set<() => void>()
function loadSettings(): void {
  window.steamtv.getSettings().then((s) => {
    bar = s.musicBar
    for (const listener of settingsListeners) listener()
  })
}
let settingsStarted = false
function subscribeSettings(listener: () => void): () => void {
  if (!settingsStarted) {
    settingsStarted = true
    loadSettings()
    window.addEventListener(MUSIC_BAR_EVENT, loadSettings)
  }
  settingsListeners.add(listener)
  return () => void settingsListeners.delete(listener)
}
const useMusicBar = (): MusicBar => useSyncExternalStore(subscribeSettings, () => bar)

const useSong = (): MusicTags | null => useSyncExternalStore(subscribe, current)

/** When the last song started, by its path: a new screen's bar carries on the same peek, not a new one. */
let lastSong: string | null = null
let peekUntil = 0

/**
 * Whether the bar opens its second row, and whether Down from the bar can reach it. Open while
 * music plays ('always'), for a few seconds as each song starts ('auto'), or never ('off').
 * `focused`: the cursor's on the row's buttons (auto keeps it down meanwhile).
 */
export function useNowPlayingOpen(focused: boolean): { open: boolean; reachable: boolean } {
  const mode = useMusicBar()
  const song = useSong()
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!song || song.path === lastSong) return
    lastSong = song.path
    peekUntil = Date.now() + PEEK_MS
    redraw((n) => n + 1)
  }, [song])
  const peeking = Date.now() < peekUntil
  useEffect(() => {
    if (!peeking) return
    const timer = setTimeout(() => redraw((n) => n + 1), peekUntil - Date.now() + 20)
    return () => clearTimeout(timer)
  }, [peeking])
  const reachable = !!song && mode !== 'off'
  const open = reachable && (mode === 'always' || peeking || focused)
  return { open, reachable }
}

const name = (song: MusicTags): string => (song.artist ? `${song.artist} - ${song.title}` : song.title)

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The player's state, redrawn as it changes (the time, a few times a second). */
const usePlayer = () => useSyncExternalStore(subscribe, playerState)

/** The pill's icons, drawn in the text's colour (lit with it under the cursor). */
const ICONS = {
  previous: (
    <svg className="nav-now-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="2" width="2.5" height="12" />
      <path d="M14.5 2v12L5 8z" />
    </svg>
  ),
  next: (
    <svg className="nav-now-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 2v12L11 8z" />
      <rect x="12" y="2" width="2.5" height="12" />
    </svg>
  ),
  stop: (
    <svg className="nav-now-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="1" />
    </svg>
  ),
  play: (
    <svg className="nav-now-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 1.5v13L14.5 8z" />
    </svg>
  ),
  // Level bars: the full-screen player and its visualizer.
  nowPlaying: (
    <svg className="nav-now-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="7" width="2.5" height="7" rx="0.5" />
      <rect x="5.25" y="2" width="2.5" height="12" rx="0.5" />
      <rect x="9" y="5" width="2.5" height="9" rx="0.5" />
      <rect x="12.75" y="9" width="2.5" height="5" rx="0.5" />
    </svg>
  )
}

export function NowPlayingRow({ onFocusChange }: { onFocusChange: (focused: boolean) => void }) {
  const state = usePlayer()
  const song = useSong()
  if (!song) return null
  const { time, duration } = state
  const button = (label: string, icon: ReactElement, onClick: (event: MouseEvent<HTMLButtonElement>) => void) => (
    <button className={`nav-now-icon ${NOW_PLAYING_BUTTON}`} tabIndex={-1} aria-label={label} data-focusable="" data-select-sound="move" onClick={onClick}>
      {icon}
    </button>
  )
  return (
    <div
      className="nav-now"
      // The cursor on a button keeps the row down; off them both, it may fold away.
      onFocus={() => onFocusChange(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onFocusChange(false)
      }}
    >
      <span className="nav-now-song-part">
        <span className="nav-now-label display">Now playing:</span>
        <span className="nav-now-song">{name(song)}</span>
      </span>
      <span className="nav-now-controls">
        {duration > 0 && (
          <span className="nav-now-time">
            {clock(time)}/{clock(duration)}
          </span>
        )}
        <span className="nav-now-pill">
          {button('Previous', ICONS.previous, previous)}
          {button(state.playing ? 'Stop' : 'Play', state.playing ? ICONS.stop : ICONS.play, toggle)}
          {button('Next', ICONS.next, () => void next())}
          {/* Back from Now playing comes back to this button. */}
          {button('Now playing', ICONS.nowPlaying, (event) => openNowPlaying(event.currentTarget))}
        </span>
      </span>
    </div>
  )
}
