import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { inMore, useTabArrangement } from '../availableTabs'
import { GearIcon, PowerIcon } from './icons'
import { ClockCorner } from './ClockCorner'
import { PowerMenu } from './PowerMenu'
import { focus, keepCursorInBar, takeBarCursor } from '../input/focus'
import { MUSIC_BAR_EVENT } from '../input/songs'
import { MORE_LABEL, TAB_LIST } from '../../../shared/tabs'
import { NowPlayingRow, useNowPlayingOpen } from './NowPlayingRow'
import { THEME_CHANGED_EVENT } from '../theme'

export type Screen = 'home' | 'steam' | 'apps' | 'media' | 'music' | 'switch' | 'ps2' | 'psx' | 'psp' | 'psvita' | 'ps3' | 'ps4' | 'xbox' | 'xbox360' | 'gamecube' | 'wii' | 'wiiu' | 'dreamcast' | 'saturn' | 'n64' | 'nes' | 'snes' | 'mastersystem' | 'genesis' | 'sega32x' | 'segacd' | 'tg16' | 'atari7800' | 'jaguar' | 'gb' | 'gbc' | 'nds' | 'n3ds' | 'gba' | 'gamegear' | 'lynx' | 'neogeo' | 'neogeocd' | 'pcfx' | 'arcade' | 'more' | 'settings' | 'blanks'

/** Opens a screen by name (detail: the Screen): the Apps tab's Music tile opens the Music tab. App listens. */
export const OPEN_SCREEN_EVENT = 'steamtv:open-screen'

/** The bar's tabs, in order (Settings and power sit either side of them). */
export const TABS = TAB_LIST as { id: Screen; label: string }[]


/** Whether the last bar had its second row open, for the next screen's bar to start from. */
let rowWasOpen = false

/** Marks where the cursor was when the music button took it to the row: B (or the button again) goes back there. */
const MUSIC_RETURN = 'data-music-return'

export function NavBar({ active, onNavigate }: { active: Screen; onNavigate: (screen: Screen) => void }) {
  const [powerOpen, setPowerOpen] = useState(false)
  // Tabs with nothing to show (no Steam, or no games for a console) are left out; the rest
  // sit in the bar or More, as arranged in Settings → Tabs. More's tab comes last, once
  // anything's in it, and is the one lit while you're on one of its tabs.
  const arrangement = useTabArrangement()
  const label = (id: Screen): { id: Screen; label: string } => TABS.find((t) => t.id === id) ?? { id, label: id }
  const bar = ['home' as const, ...arrangement.bar].map(label)
  if (arrangement.more.length) bar.push({ id: 'more', label: MORE_LABEL })
  const lit: Screen = inMore(active) ? 'more' : active
  // The second row: the song playing, for a few seconds as each song starts, and while the
  // cursor's on it. Each screen has its own bar, so a new one
  // starts as the last was, then opens or closes (animating the line).
  const [rowFocused, setRowFocused] = useState(false)
  const { open: shown, reachable } = useNowPlayingOpen(rowFocused)
  // A row taken away while the cursor was on it never says it lost it.
  useEffect(() => {
    if (!reachable) setRowFocused(false)
  }, [reachable])
  // The music button (R3): the cursor onto Next (the button it used to be), the row down and lit;
  // pressed again, back where it was. Moving off the row (Up to the tabs, Down to the page) leaves
  // it too, and the row's buttons stop being somewhere the cursor can go.
  const navRef = useRef<HTMLElement>(null)
  const [selecting, setSelecting] = useState(false)
  const [returnMarked, setReturnMarked] = useState(false)
  useEffect(() => {
    if (rowFocused) return
    setSelecting(false)
    setReturnMarked(false)
    document.querySelectorAll(`[${MUSIC_RETURN}]`).forEach((el) => el.removeAttribute(MUSIC_RETURN))
  }, [rowFocused])
  useEffect(() => {
    const onMusicBar = (): void => {
      const nav = navRef.current
      // Each screen has its own bar: the one showing answers.
      if (!nav?.getClientRects().length) return
      if (nav.querySelector('.nav-now')?.contains(document.activeElement)) {
        const back = document.querySelector<HTMLElement>(`[${MUSIC_RETURN}]`)
        focus(back ?? nav.querySelector<HTMLElement>('.nav-tab-list .nav-tab.active') ?? nav.querySelector<HTMLElement>('.nav-tab')!)
        return
      }
      document.querySelectorAll(`[${MUSIC_RETURN}]`).forEach((el) => el.removeAttribute(MUSIC_RETURN))
      const was = document.activeElement
      const mark = was instanceof HTMLElement && was !== document.body && !nav.contains(was)
      if (mark) was.setAttribute(MUSIC_RETURN, '')
      setReturnMarked(mark)
      setSelecting(true)
    }
    window.addEventListener(MUSIC_BAR_EVENT, onMusicBar)
    return () => window.removeEventListener(MUSIC_BAR_EVENT, onMusicBar)
  }, [])
  // Once the row's buttons can take it: onto Next.
  useEffect(() => {
    if (!selecting) return
    const next = navRef.current?.querySelector<HTMLElement>('.nav-now-icon[aria-label="Next"]')
    if (next && !navRef.current?.querySelector('.nav-now')?.contains(document.activeElement)) focus(next)
  }, [selecting])
  const [open, setOpen] = useState(rowWasOpen)
  useEffect(() => {
    // Two frames, so the starting state is drawn before the change.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setOpen(shown))
    })
    return () => cancelAnimationFrame(frame)
  }, [shown])
  useEffect(() => {
    rowWasOpen = open
  }, [open])
  // The second row runs from Home's left edge to the last tab's right edge (More's), which move
  // as tabs come and go (the tabs are centred): measured in the bar's own units, so the stage's
  // scaling doesn't matter, and again whenever the tabs' widths change (fonts loading).
  const tabList = useRef<HTMLDivElement>(null)
  const [rowSpan, setRowSpan] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const list = tabList.current
    if (!list) return
    const measure = (): void => {
      const tabs = list.parentElement
      if (!tabs) return
      // Under the tabs; a theme's top bar with Settings and power in line (Slate's Capsule, Chips) has it
      // as wide as the whole bar, edge to edge.
      if (getComputedStyle(tabs).getPropertyValue('--music-span').trim() === 'bar') {
        const left = tabs.offsetLeft
        const width = tabs.offsetWidth
        setRowSpan((was) => (was && was.left === left && was.width === width ? was : { left, width }))
        return
      }
      const first = list.firstElementChild as HTMLElement | null
      const last = list.lastElementChild as HTMLElement | null
      if (!first || !last) return
      // From the tabs' boxes on screen, back into the bar's units: a theme's top bar can make the tab
      // list their offset parent (Slate's Capsule blurs behind it), so offsetLeft can't be trusted.
      const box = tabs.getBoundingClientRect()
      const scale = box.width / tabs.offsetWidth || 1
      const left = Math.round(tabs.offsetLeft + (first.getBoundingClientRect().left - box.left) / scale)
      const right = Math.round(tabs.offsetLeft + (last.getBoundingClientRect().right - box.left) / scale)
      setRowSpan((was) => (was && was.left === left && was.width === right - left ? was : { left, width: right - left }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    // A theme's top bar moves and pads the tabs: measure again once it's drawn.
    const onTheme = (): void => void requestAnimationFrame(measure)
    window.addEventListener(THEME_CHANGED_EVENT, onTheme)
    return () => {
      observer.disconnect()
      window.removeEventListener(THEME_CHANGED_EVENT, onTheme)
    }
  }, [])
  // Picked from the bar, a screen keeps the cursor on its tab (before the screen's own default focus runs).
  useEffect(takeBarCursor, [])
  const pick = (id: Screen): void => {
    keepCursorInBar()
    onNavigate(id)
  }

  const tab = (id: Screen, content: React.ReactNode, label: string, icon = false) => (
    <button
      key={id}
      className={`nav-tab display${icon ? ' nav-icon-tab' : ''}${id === lit ? ' active' : ''}`}
      tabIndex={-1}
      aria-label={label}
      data-focusable=""
      data-select-sound="move"
      onClick={() => pick(id)}
    >
      {content}
    </button>
  )

  // Settings and power are pinned to either end of the bar; the tabs are centred between them.
  return (
    <>
      <ClockCorner side="left" />
      {/* Up from the second row goes to the tab above it. */}
      <nav ref={navRef} className={`nav${open ? ' more-open' : ''}${rowFocused ? ' music-selecting' : ''}`} data-focus-direct="">
        {/* The bar's shade (Henry's design): lighter than the cards, filled from the top of the screen down
            to the upper curve, a soft shadow under it and a 1px edge. Under it a second, fainter layer that
            peeks out below and slides down to hold the second row (the music). */}
        <svg className="nav-shade" width="1848" height="96" viewBox="0 0 1848 96" fill="none" aria-hidden="true">
          <path className="nav-shade-lower" fill="url(#nav-shade-paint)" />
          {/* The music row selected: the lamp's glow inside the lower layer, rising from its line (clipped to it). */}
          <path className="nav-line-lower nav-line-glow" fill="none" />
          {/* Its line 2px, half what it was (Henry 2026-12-07). */}
          <path className="nav-line-lower" stroke="url(#nav-edge-paint)" strokeWidth="2" />
          <path className="nav-shade-fill" fill="url(#nav-shade-paint)" />
          {/* Its bottom edge: a 4px line in the same gradient (Henry 2026-12-06). */}
          <path className="nav-shade-edge" stroke="url(#nav-edge-paint)" strokeWidth="4" />
          <defs>
            {/* The empty cards' frosted colours (tokens.css --frost-*): warm taupe fill, its paler edge.
                Gone by the ends (Henry's drawing), so it doesn't run past the corners' clock and weather. */}
            <linearGradient id="nav-shade-paint" x1="1846.43" y1="35.29" x2="-0.2" y2="35.29" gradientUnits="userSpaceOnUse">
              <stop style={{ stopColor: 'var(--nav-rule)' }} stopOpacity="0" />
              <stop offset="0.5" style={{ stopColor: 'var(--nav-rule)' }} />
              <stop offset="1" style={{ stopColor: 'var(--nav-rule)' }} stopOpacity="0" />
            </linearGradient>
            {/* The lower layer's glow while the cursor's in the music row: the accent, gone by the ends. */}
            <linearGradient id="nav-glow-paint" x1="1846.43" y1="35.29" x2="-0.2" y2="35.29" gradientUnits="userSpaceOnUse">
              {/* Only along the middle, none on the curved ends (Henry 2026-12-06). */}
              <stop offset="0.2" style={{ stopColor: 'var(--color-accent)' }} stopOpacity="0" />
              <stop offset="0.32" style={{ stopColor: 'var(--color-accent)' }} />
              <stop offset="0.68" style={{ stopColor: 'var(--color-accent)' }} />
              <stop offset="0.8" style={{ stopColor: 'var(--color-accent)' }} stopOpacity="0" />
            </linearGradient>
            {/* The inner glow's colour: the lamp's core along the middle only, none on the curved ends. */}
            <linearGradient id="nav-lamp-mid-paint" x1="1846.43" y1="35.29" x2="-0.2" y2="35.29" gradientUnits="userSpaceOnUse">
              <stop offset="0.2" style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0" />
              {/* The cream at 40% (Henry 2026-12-06: halved, then 20% less again). */}
              <stop offset="0.32" style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0.4" />
              <stop offset="0.68" style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0.4" />
              <stop offset="0.8" style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0" />
            </linearGradient>
            <clipPath id="nav-lower-clip">
              <path className="nav-shade-lower" />
            </clipPath>
            {/* The lower line lit (the music row selected): the lamp's hot core, gone by the ends. */}
            <linearGradient id="nav-lamp-paint" x1="1846.43" y1="35.29" x2="-0.2" y2="35.29" gradientUnits="userSpaceOnUse">
              <stop style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0" />
              <stop offset="0.5" style={{ stopColor: 'var(--nav-shine)' }} />
              <stop offset="1" style={{ stopColor: 'var(--nav-shine)' }} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="nav-edge-paint" x1="1846.43" y1="35.29" x2="-0.2" y2="35.29" gradientUnits="userSpaceOnUse">
              <stop style={{ stopColor: 'var(--nav-rule-lit)' }} stopOpacity="0" />
              <stop offset="0.5" style={{ stopColor: 'var(--nav-rule-lit)' }} />
              <stop offset="1" style={{ stopColor: 'var(--nav-rule-lit)' }} stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <div className="nav-tabs" data-focus-memory="nav">
          {tab('settings', <GearIcon />, 'Settings', true)}
          <div className="nav-tab-list" ref={tabList}>
            {bar.map((t) => tab(t.id, t.label, t.label))}
          </div>
          <span className="nav-power">
            <button
              id="power-button"
              className={`nav-tab display nav-icon-tab${powerOpen ? ' open' : ''}`}
              tabIndex={-1}
              aria-label="Power"
              aria-haspopup="menu"
              aria-expanded={powerOpen}
              data-focusable=""
              data-select-sound="move"
              onClick={() => setPowerOpen(true)}
            >
              <PowerIcon />
            </button>
            {powerOpen && <PowerMenu onClose={() => setPowerOpen(false)} />}
          </span>
        </div>
        {/* After the bar's tabs, so a screen with nothing in it starts on Settings, not here.
            B from it goes up to the bar's tab you're on. */}
        <div
          className="nav-more-list"
          style={rowSpan ? { left: rowSpan.left, width: rowSpan.width } : undefined}
          data-focus-memory="nav-more"
          // B from the row: back where the music button was pressed, else the tab you're on.
          data-back-focus={returnMarked ? `[${MUSIC_RETURN}]` : '.nav-tab-list .nav-tab.active'}
          aria-hidden={!open}
        >
          {reachable && <NowPlayingRow selectable={selecting} onFocusChange={setRowFocused} />}
        </div>
      </nav>
      <ClockCorner side="right" />
    </>
  )
}
