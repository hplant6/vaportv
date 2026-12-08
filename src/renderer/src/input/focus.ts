import { useEffect, useRef } from 'react'
import { play } from './sounds'

export type Direction = 'up' | 'down' | 'left' | 'right'

const FOCUSABLE = '[data-focusable]'
/** Rows whose tops are within this many px count as the same row. */
const ROW_TOLERANCE = 40

// Last focused element per `data-focus-memory` group, so re-entering a row
// lands where you left it instead of on whatever happens to be nearest.
const remembered = new Map<string, HTMLElement>()

function current(): HTMLElement | null {
  const el = document.activeElement
  return el instanceof HTMLElement && el.matches(FOCUSABLE) ? el : null
}

function memoryGroup(el: HTMLElement): string | undefined {
  return el.closest<HTMLElement>('[data-focus-memory]')?.dataset.focusMemory
}

export function focus(el: HTMLElement): void {
  const group = memoryGroup(el)
  if (group) remembered.set(group, el)
  noteWindowFocus(el)
  el.focus({ preventScroll: true })
}

// Where the cursor was last in each window (a .dialog-backdrop), to put it back when a window
// opened over it closes. Not while it's covered: the cursor passing through it then isn't where
// it was left.
const windowFocus = new WeakMap<Element, HTMLElement>()

export function noteWindowFocus(el: HTMLElement): void {
  const owner = el.closest('.dialog-backdrop')
  if (owner && !owner.classList.contains('covered')) windowFocus.set(owner, el)
}

/** Where the cursor was last in this window, if it's still there. */
export function lastWindowFocus(owner: Element): HTMLElement | null {
  const el = windowFocus.get(owner)
  return el?.isConnected && owner.contains(el) ? el : null
}

/**
 * For screens that load their content after opening: once it's there, move focus
 * into it unless the user has already gone somewhere other than the menu, or picked
 * this screen from the menu and so stays there (data-stay, set by takeBarCursor).
 */
export function focusContentDefault(): void {
  const el = document.activeElement
  if (!(el instanceof HTMLElement) || !el.matches(FOCUSABLE) || (el.closest('.nav') && !el.hasAttribute('data-stay'))) focusDefault()
}

/** Set when a screen is picked from the bar (a tab, or L1/R1 there): the new screen's bar keeps the cursor. */
let stayInBar = false

export function keepCursorInBar(): void {
  stayInBar = true
}

/**
 * The new screen's bar: if the last screen was left from the bar, the cursor goes to the tab you're on and stays,
 * however the screen's content loads. It's moved on like any other focus.
 */
export function takeBarCursor(): void {
  if (!stayInBar) return
  stayInBar = false
  const tab = document.querySelector<HTMLElement>('.nav .nav-tab.active')
  if (!tab) return
  markStay(tab)
  focus(tab)
}

/** The cursor stays here when the screen's content loads (it was put in the bar on purpose). */
function markStay(el: HTMLElement): void {
  el.dataset.stay = ''
  el.addEventListener('blur', () => delete el.dataset.stay, { once: true })
}

export function focusDefault(): void {
  const el = document.querySelector<HTMLElement>('[data-focus-default]') ?? document.querySelector<HTMLElement>(FOCUSABLE)
  if (el) focus(el)
}

function horizontal(from: DOMRect, candidates: HTMLElement[], sign: 1 | -1): HTMLElement | undefined {
  const fromX = from.left + from.width / 2
  let best: HTMLElement | undefined
  let bestDistance = Infinity
  for (const el of candidates) {
    const rect = el.getBoundingClientRect()
    if (rect.bottom <= from.top || rect.top >= from.bottom) continue
    const distance = (rect.left + rect.width / 2 - fromX) * sign
    if (distance > 1 && distance < bestDistance) {
      best = el
      bestDistance = distance
    }
  }
  return best
}

function vertical(from: DOMRect, candidates: HTMLElement[], sign: 1 | -1): HTMLElement | undefined {
  const fromX = from.left + from.width / 2
  const scored = candidates
    .map((el) => {
      const rect = el.getBoundingClientRect()
      const gap = sign === 1 ? rect.top - from.bottom : from.top - rect.bottom
      const offset = Math.max(rect.left - fromX, 0, fromX - rect.right)
      return { el, gap, offset }
    })
    .filter((c) => c.gap > -1)
  if (!scored.length) return undefined
  const nearestRow = Math.min(...scored.map((c) => c.gap))
  // Lined up best, then nearest: in a scrolled list, the hidden row just above and Sort over the
  // list can both be within the tolerance, and Sort (first in the page) used to win, so Up
  // jumped past the rest of the list.
  return scored.filter((c) => c.gap <= nearestRow + ROW_TOLERANCE).sort((a, b) => a.offset - b.offset || a.gap - b.gap)[0].el
}

/**
 * Where a data-nav-* selector sends the cursor: its first match, or with a "nearest:" prefix, whichever match lines up
 * best with where it's coming from (the bar's tabs down into the second row: the tab under the one you're on).
 */
function namedTarget(named: string, from: DOMRect, direction: Direction): HTMLElement | null {
  if (!named.startsWith('nearest:')) return document.querySelector<HTMLElement>(named)
  const across = direction === 'up' || direction === 'down'
  const centre = across ? from.left + from.width / 2 : from.top + from.height / 2
  let best: HTMLElement | null = null
  let bestOffset = Infinity
  for (const el of document.querySelectorAll<HTMLElement>(named.slice('nearest:'.length))) {
    const r = el.getBoundingClientRect()
    const offset = Math.abs((across ? r.left + r.width / 2 : r.top + r.height / 2) - centre)
    if (offset < bestOffset) [best, bestOffset] = [el, offset]
  }
  return best
}

export type InputSource = 'keyboard' | 'gamepad'

// In Desktop Mode, Steam also turns the controller's d-pad into arrow keys, so one
// press arrives twice. A same-direction move from the other source this soon after
// is that echo.
const ECHO_WINDOW = 80
let lastMove: { direction: Direction; source: InputSource; at: number } | null = null

export function move(direction: Direction, source: InputSource): void {
  const now = performance.now()
  if (lastMove && lastMove.direction === direction && lastMove.source !== source && now - lastMove.at < ECHO_WINDOW) return
  lastMove = { direction, source, at: now }
  window.steamtv.logInput(`move ${direction} from ${source}`)

  // A row picked up to be moved (Settings → Tabs) takes the directions instead of the cursor.
  if (grabbed()) {
    window.dispatchEvent(new CustomEvent(GRAB_MOVE_EVENT, { detail: direction }))
    play('move')
    return
  }
  // So does a viewer that uses them itself (the Files app's: next picture, skip in a video).
  if (document.querySelector('[data-own-directions]')) {
    window.dispatchEvent(new CustomEvent(OWN_DIRECTION_EVENT, { detail: direction }))
    return
  }

  const from = current()
  // The cursor lost (what it was on went away): back into the open menu or keyboard if there is
  // one, not out to the screen behind it (which could close it).
  const open = trap()
  if (!from && open) {
    const first = open.querySelector<HTMLElement>(FOCUSABLE)
    if (first) focus(first)
    return
  }
  if (!from) return focusDefault()

  const candidates = [...(trap() ?? document).querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el !== from)
  // With a menu open (a focus trap: a drop-down, a window), a way out named by the page around it
  // (a grid's data-nav-left-out into the left bar, say) doesn't count: only what's inside the
  // menu. Left in a drop-down whose choices run up and down goes nowhere, and it stays open.
  const within = (el: HTMLElement | null | undefined): HTMLElement | null => (el && (!open || open.contains(el)) ? el : null)
  const rect = from.getBoundingClientRect()
  // An element can name where a direction goes (data-nav-right=".selector"), e.g. a
  // Settings category into its pane, whose first row may not line up with it. A
  // container can too, for everything in it: left from anywhere in a Settings pane is
  // its own category, wherever the pane has scrolled to.
  const key = `nav${direction[0].toUpperCase()}${direction.slice(1)}` as const
  const fromContainer = from.dataset[key] === undefined
  const named = from.dataset[key] ?? from.parentElement?.closest<HTMLElement>(`[data-nav-${direction}]`)?.dataset[key]
  // Up and down stay within a column marked data-nav-scope (Settings' categories, its
  // pane); past its top they may only leave for things outside every scope (the nav bar).
  const scope = from.closest('[data-nav-scope]')
  const upDown = (sign: 1 | -1): HTMLElement | undefined =>
    scope
      ? (vertical(rect, candidates.filter((el) => scope.contains(el)), sign) ??
        vertical(rect, candidates.filter((el) => !el.closest('[data-nav-scope]')), sign))
      : vertical(rect, candidates, sign)
  // A container can also name where a direction goes once nothing in it lies that way
  // (data-nav-left-out): left from a grid's first column into the bar beside it, at the
  // list it shows, wherever the card sits up or down.
  const outKey = `${key}Out` as const
  const edge = !named ? from.parentElement?.closest<HTMLElement>(`[data-nav-${direction}-out]`) : null
  // What lies that way inside it, if anything: that, and never something outside nearer by. A
  // card a carousel has slid under the left bar (holding left outruns the row's slide) is nearer
  // the bar's list than the card before it, so left jumped out of the row halfway along.
  let inside: HTMLElement | undefined
  if (edge && (direction === 'left' || direction === 'right')) {
    inside = horizontal(rect, candidates.filter((el) => edge.contains(el)), direction === 'right' ? 1 : -1)
    const out = inside ? null : within(namedTarget(edge.dataset[outKey] ?? '', rect, direction))
    if (out) {
      focus(out)
      play('move')
      return
    }
  }
  let target =
    (named ? within(namedTarget(named, rect, direction)) : null) ??
    inside ??
    (direction === 'left' || direction === 'right'
      ? horizontal(rect, candidates, direction === 'right' ? 1 : -1)
      : upDown(direction === 'down' ? 1 : -1))
  if (!target) return

  // Re-entering a row returns to where you were in it; a container's own target
  // (a pane's category) is exact, so it isn't swapped for that. Nor is a move between
  // rows inside a data-focus-direct container (the bar and its second row): it goes to what
  // lies that way.
  const group = memoryGroup(target)
  const direct = from.closest('[data-focus-direct]')
  if (group && group !== memoryGroup(from) && !(named && fromContainer) && !(direct && direct.contains(target))) {
    const last = remembered.get(group)
    if (last?.isConnected) target = last
  }
  // Which way the cursor came, for a card to tip that way (app.css) while it's selected.
  const arrived = target
  arrived.dataset.arrive = direction
  arrived.addEventListener('blur', () => delete arrived.dataset.arrive, { once: true })
  // Moved along the bar (or down into its second row, the music) before the screen's content
  // has loaded: the cursor's still there on purpose, so the content doesn't take it when it comes.
  if (from.hasAttribute('data-stay') && target.closest('.nav')) markStay(target)
  focus(target)
  play('move')
}

/** B on a controller; Escape, Backspace or Back (a remote's) on a keyboard. Screens listen for this. */
export const BACK_EVENT = 'steamtv:back'
/** B while a focus trap (e.g. the power menu) is open: it closes instead of going back. Windows take it through useTrapClose. */
export const TRAP_CLOSE_EVENT = 'steamtv:close-trap'

// B goes to one window: the newest open. Each window says what B does in it with useTrapClose,
// registered as it opens, so they stack in the order they opened; B runs only the newest (one
// can step out, `enabled` false, while its keyboard is up, say). So a window opened from another
// (Customize → Sources → Copy music) closes alone.
interface Closer {
  run: () => void
}
const closers: Closer[] = []

/**
 * What B does in a window while it's open: close it, or step back within it. `handler` is the
 * latest each time (no stale state); `enabled` false passes B to the window under it instead.
 */
/**
 * useTrapClose for B set up inside an effect, alongside other listeners: the effect puts its
 * handler in the slot (and null on cleanup). The slot keeps its place in the stack while the
 * effect re-runs, which re-adding a listener wouldn't.
 */
export function useTrapCloseSlot(enabled = true): { current: (() => void) | null } {
  const slot = useRef<(() => void) | null>(null)
  useTrapClose(() => slot.current?.(), enabled)
  return slot
}

export function useTrapClose(handler: () => void, enabled = true): void {
  const closer = useRef<Closer>({ run: handler })
  closer.current.run = handler
  // Taking B from the moment it's enabled: a window that's always there and shows when it's
  // needed (the sleep countdown) goes on top as it shows; one back from its keyboard, likewise.
  useEffect(() => {
    if (!enabled) return
    const c = closer.current
    closers.push(c)
    return () => {
      const at = closers.indexOf(c)
      if (at >= 0) closers.splice(at, 1)
    }
  }, [enabled])
}

/** An open menu that keeps the cursor inside it until closed. */
export function trap(): HTMLElement | null {
  // The topmost when one opens over another (the player over a show's page): the last drawn.
  const all = document.querySelectorAll<HTMLElement>('[data-focus-trap]')
  return all.length ? all[all.length - 1] : null
}

/** While an element marked data-grabbed is picked up, directions arrive as this (detail: the Direction). */
export const GRAB_MOVE_EVENT = 'steamtv:grab-move'
/** B while something is picked up: put it back where it was. */
export const GRAB_CANCEL_EVENT = 'steamtv:grab-cancel'

/** While an element marked data-own-directions is open, directions arrive as this instead (detail: the Direction). */
export const OWN_DIRECTION_EVENT = 'steamtv:own-direction'

function grabbed(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-grabbed]')
}

export function back(): void {
  window.steamtv.logInput('back')
  play('move')
  if (grabbed()) return void window.dispatchEvent(new Event(GRAB_CANCEL_EVENT))
  if (!trap()) return void window.dispatchEvent(new Event(BACK_EVENT))
  // Only the newest window (useTrapClose). The event still goes out for anything not using it.
  const top = closers.at(-1)
  if (top) top.run()
  else window.dispatchEvent(new Event(TRAP_CLOSE_EVENT))
}

/** L1/R1 on a controller, PageUp/PageDown on a keyboard: the previous or next tab (detail: -1 or 1). */
export const TAB_EVENT = 'steamtv:tab'
/** L1/R1 while a focus trap is open, for one that uses them (the Files app: a page at a time, the next file). */
export const TRAP_TAB_EVENT = 'steamtv:trap-tab'

export function switchTab(step: -1 | 1): void {
  // Menus that hold the cursor (the power menu), and a row being moved, stay put until done.
  if (grabbed()) return
  if (trap()) {
    window.dispatchEvent(new CustomEvent(TRAP_TAB_EVENT, { detail: step }))
    return
  }
  window.steamtv.logInput(`tab ${step > 0 ? 'next' : 'previous'}`)
  play('move')
  window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: step }))
}

/** Select (by default), or a remote's Menu key: Settings, or back Home from there. App listens for this. */
export const SETTINGS_EVENT = 'steamtv:settings'

export function openSettings(): void {
  if (trap() || grabbed()) return
  window.steamtv.logInput('settings')
  play('move')
  window.dispatchEvent(new Event(SETTINGS_EVENT))
}

/** Opens the Artwork window for a card (Game options → Change artwork). ArtworkDialog listens. */
export const ARTWORK_EVENT = 'steamtv:artwork'

/** X on a controller, the X key on a keyboard: the focused game's playlists. GameDialog listens. */
export const PLAYLIST_EVENT = 'steamtv:playlist'

/** X in search, over Claude's playlist before it's saved: takes the card out of it. SearchScreen listens; detail is the card. */
export const SEARCH_PICK_EVENT = 'steamtv:search-pick'

export function playlist(): void {
  const el = current()
  // A film, show or episode: its playlists, on a tab or over a show's page (itself a trap).
  const open = trap()
  if (open?.classList.contains('search-app')) {
    if (el?.dataset.itemId) window.dispatchEvent(new CustomEvent(SEARCH_PICK_EVENT, { detail: el }))
    return
  }
  // In the Claude app: stop speaking this reply.
  if (open?.classList.contains('claude-app')) return void window.dispatchEvent(new Event(CLAUDE_QUIET_EVENT))
  if (el?.dataset.mediaSource && (!open || open.classList.contains('media-show')) && !grabbed()) {
    window.dispatchEvent(new CustomEvent(MEDIA_PLAYLIST_EVENT, { detail: el }))
    return
  }
  // A song (the Music tab's pages, the folder browser): add it to a playlist, as a game or film
  // does. Its own menu, or a playlist picker already open, keeps the button.
  if (el?.dataset.songPath && !open?.classList.contains('music-song-menu') && !grabbed()) {
    window.steamtv.logInput(`playlist song ${el.dataset.title ?? el.dataset.songPath}`)
    window.dispatchEvent(new CustomEvent(MUSIC_PLAYLIST_EVENT, { detail: el }))
    return
  }
  // Menus that hold the cursor stay put.
  if (open || grabbed()) return
  window.steamtv.logInput(`playlist ${el?.getAttribute('aria-label') ?? el?.dataset.itemId ?? 'nothing'}`)
  // An album (the Music tab, the Music row on Home): all its songs, to a playlist.
  if (el?.dataset.albumId) return void window.dispatchEvent(new CustomEvent(MUSIC_PLAYLIST_EVENT, { detail: el }))
  if (el?.dataset.itemId || el?.dataset.appId) window.dispatchEvent(new CustomEvent(PLAYLIST_EVENT, { detail: el }))
}

/** X on a song or an album: add it to a playlist. SongMenu listens; detail is the row or card. */
export const MUSIC_PLAYLIST_EVENT = 'steamtv:music-playlist'

/** R2 (by default), H on a keyboard: the buttons and what they do, along the bottom. ControlsGuide listens. */
export const CONTROLS_GUIDE_EVENT = 'steamtv:controls-guide'

/** L2 (by default), L on a keyboard: shows or hides the tab’s left bar. */
export const SIDE_BAR_EVENT = 'steamtv:side-bar'
/** L2 over a screen marked data-side-bar (the Music app): its own left column. */
export const TRAP_SIDE_BAR_EVENT = 'steamtv:trap-side-bar'

/**
 * While a film or episode plays (the media player), the left-bar and button-guide buttons (L2
 * and R2 by default) skip back or on 10 seconds instead: detail is the seconds. MediaPlayer listens.
 */
export const PLAYER_SKIP_EVENT = 'steamtv:player-skip'
/** While one plays, the favourite button (Y) opens Audio & subtitles. MediaPlayer listens. */
export const PLAYER_TRACKS_EVENT = 'steamtv:player-tracks'
const inPlayer = (): boolean => !!trap()?.classList.contains('media-player')

export function sideBar(): void {
  if (inPlayer()) {
    window.dispatchEvent(new CustomEvent(PLAYER_SKIP_EVENT, { detail: -10 }))
    return
  }
  if (grabbed()) return
  const open = trap()
  // A screen with its own left column (the Music app's places) hides and shows that.
  if (open?.hasAttribute('data-side-bar')) return void window.dispatchEvent(new Event(TRAP_SIDE_BAR_EVENT))
  if (open) return
  window.steamtv.logInput('side bar')
  window.dispatchEvent(new Event(SIDE_BAR_EVENT))
}

export function controlsGuide(): void {
  if (inPlayer()) {
    window.dispatchEvent(new CustomEvent(PLAYER_SKIP_EVENT, { detail: 10 }))
    return
  }
  window.steamtv.logInput('controls guide')
  window.dispatchEvent(new Event(CONTROLS_GUIDE_EVENT))
}

/** The sound-off press (both sticks, unless moved): pistonTV's sound off, or back on. BackgroundMusic listens. */
export const SOUND_OFF_EVENT = 'steamtv:sound-off'

export function toggleSound(): void {
  window.steamtv.logInput('sound off/on')
  window.dispatchEvent(new Event(SOUND_OFF_EVENT))
}

/** Start on a controller, G on a keyboard: the focused game's or app's details and settings. */
export const GAME_MENU_EVENT = 'steamtv:game-menu'
/** The same again while they're open: closes them. */
export const GAME_MENU_CLOSE_EVENT = 'steamtv:game-menu-close'

/** Start on a film, show or episode (a card with data-media-source): its details. MediaDetails listens; detail is the card. */
export const MEDIA_DETAILS_EVENT = 'steamtv:media-details'
/** Y on one: favourite on its server, or not. MediaDetails listens; detail is the card. */
export const MEDIA_FAVORITE_EVENT = 'steamtv:media-favorite'
/** X on one: its playlists. MediaDetails listens; detail is the card. */
export const MEDIA_PLAYLIST_EVENT = 'steamtv:media-playlist'

/** Start on an album's card on the Music tab: its window (detail: the card, with data-album-id). */
export const ALBUM_MENU_EVENT = 'steamtv:album-menu'

/** The game-options button on a song: SongMenu opens (detail: the song's row). */
export const SONG_MENU_EVENT = 'steamtv:song-menu'

export function gameMenu(): void {
  const open = trap()
  if (open?.classList.contains('game-panel')) window.dispatchEvent(new Event(GAME_MENU_CLOSE_EVENT))
  const el = current()
  // A film, show or episode: its details, on a tab or over a show's page (itself a trap).
  if (el?.dataset.mediaSource && (!open || open.classList.contains('media-show'))) {
    window.dispatchEvent(new CustomEvent(MEDIA_DETAILS_EVENT, { detail: el }))
    return
  }
  // A song (the Music tab's pages, the folder browser): its menu (Like, Start radio).
  if (el?.dataset.songPath && !open?.classList.contains('music-song-menu')) {
    window.dispatchEvent(new CustomEvent(SONG_MENU_EVENT, { detail: el }))
    return
  }
  if (open) return
  // An album on the Music tab: its window (play, playlists, favourite, hide...).
  if (el?.dataset.albumId) {
    window.dispatchEvent(new CustomEvent(ALBUM_MENU_EVENT, { detail: el }))
    return
  }
  if (el?.dataset.itemId || el?.dataset.appId) window.dispatchEvent(new CustomEvent(GAME_MENU_EVENT, { detail: el }))
}

/**
 * R3 (by default): voice search, as a remote's Menu tapped. Not over menus that hold the
 * cursor, except search itself, where it listens again.
 */
export function voiceSearch(): void {
  const open = trap()
  // In the Claude app it's talking to Claude.
  if (open?.classList.contains('claude-app')) return void window.dispatchEvent(new Event(CLAUDE_TALK_EVENT))
  // In the Music app it searches music (through Claude, when it's set up).
  if (open?.classList.contains('music-app') && !grabbed()) {
    window.steamtv.logInput('music voice search (controller)')
    return window.steamtv.startVoice('music')
  }
  if (grabbed() || (open && !open.classList.contains('search-app'))) return
  // On the Music tab too.
  if (!open && document.querySelector('.music-tab')) {
    window.steamtv.logInput('music voice search (controller, tab)')
    return window.steamtv.startVoice('music')
  }
  window.steamtv.logInput('voice search (controller)')
  window.steamtv.startVoice()
}

/** R3 (or a remote's Menu) while the Claude app is open: talk, or talk over its reply. */
export const CLAUDE_TALK_EVENT = 'steamtv:claude-talk'

/** X while the Claude app is open: stop speaking this reply (it's still written out, and the next one is spoken). */
export const CLAUDE_QUIET_EVENT = 'steamtv:claude-quiet'

/** Y on a controller, F on a keyboard: favourite the focused game. Screens listen for this. */
export const FAVORITE_EVENT = 'steamtv:favorite'

export function favorite(): void {
  const el = current()
  window.steamtv.logInput(`favorite ${el?.getAttribute('aria-label') ?? el?.dataset.itemId ?? 'nothing'}`)
  if (inPlayer()) window.dispatchEvent(new Event(PLAYER_TRACKS_EVENT))
  else if (el?.dataset.mediaSource) window.dispatchEvent(new CustomEvent(MEDIA_FAVORITE_EVENT, { detail: el }))
  else if (el) window.dispatchEvent(new CustomEvent(FAVORITE_EVENT, { detail: el }))
}

export function activate(): void {
  const el = current()
  // Inside [data-no-log] (the on-screen keyboard) only that something was pressed: each
  // key's label is a character of what's typed, a password among them.
  const label = el?.closest('[data-no-log]') ? 'key' : el?.getAttribute('aria-label') ?? el?.textContent?.slice(0, 40) ?? 'nothing'
  window.steamtv.logInput(`select ${label}`)
  if (!el) return
  // Launching gets the big sound; toggles and tab switches get the small one. "none": the
  // button plays its own (the Claude app's talk button, which R3 and a remote press too).
  const sound = el.dataset.selectSound
  if (sound !== 'none') play(sound === 'move' ? 'move' : 'launch')
  el.click()
}
