import { useEffect, useState } from 'react'
import type { BackdropStyle } from '../../shared/types'
import { SLATE_DEFAULT, slateOptions, type ThemeHome, type ThemeId, type ThemeOptions } from '../../shared/theme'

// The app's look (Settings → Theme; the model is shared/theme.ts). The CSS side is tokens.css: :root is
// pistonTV, and Slate is :root[data-theme='slate'] plus one attribute on <html> per option
// (data-surface='glass', data-focus='ring'…), each with its own block there. pistonTV sets none of
// them, so switching back to it is exact. This file is the rest: the choice and Slate's options,
// applied to <html>, and what WebGL draws (LivingPanels), which can't read CSS.

export const THEMES: { id: ThemeId; name: string; detail: string }[] = [
  { id: 'pistontv', name: 'pistonTV', detail: 'Warm charcoal and amber, lamp-lit' },
  { id: 'slate', name: 'Slate', detail: 'Clean and modern: glass, tonal or flat, your colours and type' }
]

type Ramp = [number, [number, number, number]][]

/** What LivingPanels draws, by theme: kept in step with tokens.css (--card-fill, --column-fill, --frost-stroke, --color-panel). */
export type PanelLook = {
  stops: Ramp
  columnStops: Ramp
  shine: [number, number, number]
  panelFill: [number, number, number, number]
  /** No 3D panels: LivingPanels draws nothing, and the panels keep their CSS fills (Slate's glass, tonal and flat alike). */
  flat?: boolean
}

export const PANEL_LOOKS: Record<ThemeId, PanelLook> = {
  pistontv: {
    stops: [
      [0, [0x2b, 0x22, 0x19]],
      [0.12, [0x23, 0x1d, 0x17]],
      [0.27, [0x1a, 0x17, 0x15]],
      [0.43, [0x11, 0x10, 0x0f]],
      [0.6, [0x0c, 0x0b, 0x0b]],
      [0.78, [0x0a, 0x09, 0x09]],
      [1, [0x08, 0x08, 0x08]]
    ],
    columnStops: [
      [0, [0x34, 0x2c, 0x23]],
      [0.25, [0x1c, 0x1a, 0x19]],
      [0.5, [0x10, 0x0f, 0x0f]],
      [1, [0x10, 0x0f, 0x0f]]
    ],
    shine: [209, 196, 185],
    panelFill: [190, 147, 111, 0.08]
  },
  slate: {
    stops: [[0, [0x16, 0x16, 0x16]], [1, [0x16, 0x16, 0x16]]],
    columnStops: [[0, [0x14, 0x14, 0x14]], [1, [0x14, 0x14, 0x14]]],
    shine: [0, 0, 0],
    panelFill: [255, 255, 255, 0.05],
    flat: true
  }
}

/** Fired on window when the theme or Slate's options change; detail is the ThemeId. */
export const THEME_CHANGED_EVENT = 'steamtv:theme'

// Remembered here too, so the first frame is already in the right look (the config answers a moment later).
const STORE = 'vaportv.theme'

/** What fills the Shelf's band: the game's art (a hero banner or fanart), a screenshot, its gameplay video, or its box art. */
export type ShelfPicture = 'art' | 'screenshot' | 'video' | 'cover'
const SHELF_PICTURES: ShelfPicture[] = ['art', 'screenshot', 'video', 'cover']

/** pistonShelf: the Shelf on pistonTV's theme (Slate keeps it as its Top of Home option). shelfPicture: what fills it, either theme. */
/** How the game tabs are laid out: stacked sections with the left bar, or one list (list view). */
export type TabLayout = 'sections' | 'list'

/** What list view shows on its right (Settings → Theme → Game art): the box and the video board, one of them, or the board with a still screenshot. */
export type ListArt = 'both' | 'video' | 'poster' | 'screenshot'
const LIST_ARTS: ListArt[] = ['both', 'video', 'poster', 'screenshot']

/** tabViews: a tab's own layout, where it's been set apart from the default (tabLayout), by its screen id. */
type State = { id: ThemeId; slate: ThemeOptions; pistonShelf?: boolean; shelfPicture?: ShelfPicture; tabLayout?: TabLayout; tabViews?: Record<string, TabLayout>; listArt?: ListArt; coverStickers?: boolean; tabStickers?: Record<string, boolean> }

function remembered(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<State> | null
    const picture = SHELF_PICTURES.find((p) => p === saved?.shelfPicture) ?? 'art'
    return { id: saved?.id === 'slate' ? 'slate' : 'pistontv', slate: slateOptions(saved?.slate), pistonShelf: saved?.pistonShelf === true, shelfPicture: picture, tabLayout: saved?.tabLayout === 'list' ? 'list' : 'sections', tabViews: tabViewsFrom(saved?.tabViews), listArt: LIST_ARTS.find((a) => a === saved?.listArt) ?? 'both', coverStickers: saved?.coverStickers !== false, tabStickers: tabStickersFrom(saved?.tabStickers) }
  } catch {
    return { id: 'pistontv', slate: slateOptions(undefined) }
  }
}

function tabViewsFrom(saved: unknown): Record<string, TabLayout> {
  if (!saved || typeof saved !== 'object') return {}
  return Object.fromEntries(Object.entries(saved).filter(([, v]) => v === 'list' || v === 'sections')) as Record<string, TabLayout>
}

function tabStickersFrom(saved: unknown): Record<string, boolean> {
  if (!saved || typeof saved !== 'object') return {}
  return Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean>
}

let state: State = remembered()

export const currentTheme = (): ThemeId => state.id
export const currentSlate = (): ThemeOptions => state.slate

/** Slate's options as attributes on <html> (tokens.css styles each). */
function attributes(o: ThemeOptions): Record<string, string> {
  return {
    base: o.base,
    accent: o.accent,
    surface: o.surface,
    blur: o.blur,
    corners: o.corners,
    font: o.font,
    capitals: o.capitals ? 'on' : 'off',
    focus: o.focus,
    grow: o.grow,
    tilt: o.tilt ? 'on' : 'off',
    titles: o.titles,
    ghosts: o.ghostTitles ? 'on' : 'off',
    nav: o.nav,
    density: o.density,
    home: o.home
  }
}
const ATTRIBUTES = Object.keys(attributes(slateOptions(undefined)))

function apply(next: State): void {
  const changed = next.id !== state.id || JSON.stringify(next.slate) !== JSON.stringify(state.slate) || !!next.pistonShelf !== !!state.pistonShelf || next.shelfPicture !== state.shelfPicture || next.tabLayout !== state.tabLayout || JSON.stringify(next.tabViews ?? {}) !== JSON.stringify(state.tabViews ?? {}) || next.coverStickers !== state.coverStickers || JSON.stringify(next.tabStickers ?? {}) !== JSON.stringify(state.tabStickers ?? {}) || next.listArt !== state.listArt
  state = next
  localStorage.setItem(STORE, JSON.stringify(next))
  const html = document.documentElement
  if (next.id === 'pistontv') {
    delete html.dataset.theme
    for (const key of ATTRIBUTES) delete html.dataset[key]
  } else {
    html.dataset.theme = next.id
    for (const [key, value] of Object.entries(attributes(next.slate))) html.dataset[key] = value
  }
  if (changed) window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: next.id }))
}

/**
 * Each theme's own backdrop, the one it starts with: pistonTV's Studio, Slate's Gradient Drift
 * (Henry 2026-12-09). Choosing a theme brings its backdrop along, but only when the backdrop in use
 * is still the old theme's own: one you picked yourself stays.
 */
export const THEME_BACKDROPS: Record<ThemeId, BackdropStyle> = { pistontv: 'studio', slate: 'drift' }

/** Settings → Theme: the theme. */
export async function chooseTheme(id: ThemeId): Promise<void> {
  const was = state.id
  apply({ ...state, id })
  await window.steamtv.theme.set(id)
  if (was === id) return
  const { style } = await window.steamtv.getBackdrop()
  if (style !== THEME_BACKDROPS[was]) return
  await window.steamtv.setBackdrop(THEME_BACKDROPS[id])
  // SeaBackground's BACKDROP_CHANGED_EVENT (not imported, to keep three.js out of this early module).
  window.dispatchEvent(new Event('steamtv:backdrop-changed'))
}

/** Settings → Theme: Slate's options, shown at once and saved. */
export function setSlate(options: ThemeOptions): void {
  apply({ ...state, slate: options })
  void window.steamtv.theme.setSlate(options)
}

apply(state)
// The config's copy of the theme and Slate's options (the others, the Shelf's and the tabs' layout, are kept here).
window.steamtv?.theme?.get().then(({ id, slate }) => apply({ ...state, id, slate: slateOptions(slate) }))

/** The theme in use, re-rendering when it changes. */
export function useTheme(): ThemeId {
  const [theme, setTheme] = useState(state.id)
  useEffect(() => {
    const on = (): void => setTheme(state.id)
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return theme
}

// Whether ES-DE has scraped data on this box (asked once): the Shelf is offered, and shown, only then.
let esde = false
void (typeof window !== 'undefined' && window.steamtv?.esdeAvailable ? window.steamtv.esdeAvailable() : Promise.resolve(false)).then((found) => {
  if (!found) return
  esde = true
  window.dispatchEvent(new Event(THEME_CHANGED_EVENT))
}, () => undefined)

/** Whether ES-DE has scraped data here (the Shelf's pictures), re-rendering once that's known. */
export function useEsde(): boolean {
  const [found, setFound] = useState(esde)
  useEffect(() => {
    const on = (): void => setFound(esde)
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return found
}

/** Slate's Top of Home as it shows: a saved Shelf without ES-DE's pictures is the starting point's. */
export function shownHome(home: ThemeHome): ThemeHome {
  return home === 'shelf' && !esde ? (SLATE_DEFAULT.home === 'shelf' ? 'rows' : SLATE_DEFAULT.home) : home
}

/** Whether the Shelf is switched on for the theme in use (Settings → Theme → Shelf). */
export const shelfOn = (): boolean => (state.id === 'slate' ? state.slate.home === 'shelf' : !!state.pistonShelf)

/** List view's art (Settings → Theme → Game art). */
export const listArt = (): ListArt => state.listArt ?? 'both'

export function setListArt(art: ListArt): void {
  apply({ ...state, listArt: art })
}

/** List view's art, re-rendering when it changes. */
export function useListArt(): ListArt {
  const [art, setArt] = useState(listArt)
  useEffect(() => {
    const on = (): void => setArt(listArt())
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return art
}

/**
 * The tabs' layout (Henry 2026-12-13: each tab can be Sections or List on its own). Settings → Theme → Layout is
 * the default; a tab set apart (Settings → Tabs, or the View row in the tab's Customize window or List's panel)
 * keeps its own. Without a tab: the default.
 */
export const tabLayout = (tab?: string): TabLayout => (tab ? state.tabViews?.[tab] : undefined) ?? state.tabLayout ?? 'sections'

/** The default layout, for every tab not set apart. */
export function setTabLayout(layout: TabLayout): void {
  apply({ ...state, tabLayout: layout })
}

/** A tab's own layout, or null to follow the default again. */
export const tabView = (tab: string): TabLayout | null => state.tabViews?.[tab] ?? null

export function setTabView(tab: string, layout: TabLayout | null): void {
  const views = { ...state.tabViews }
  if (layout) views[tab] = layout
  else delete views[tab]
  apply({ ...state, tabViews: views })
}

/** Flipping a tab from the tab itself (its Customize window, List's Filters): the default's own layout clears its
 *  setting, so it follows the default again; the other sets it apart. */
export function flipTabView(tab: string, layout: TabLayout): void {
  setTabView(tab, layout === tabLayout() ? null : layout)
}

/** A tab's layout (or the default, without one), re-rendering when it changes. */
export function useTabLayout(tab?: string): TabLayout {
  const [layout, setLayout] = useState(() => tabLayout(tab))
  useEffect(() => {
    const on = (): void => setLayout(tabLayout(tab))
    on()
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [tab])
  return layout
}

/**
 * Henry's stickers on games' own covers in List (Henry 2026-12-13): on by default (Settings → Theme → Stickers), each
 * tab on or off on its own from its Filters panel. Blank cases keep theirs either way.
 */
export const coverStickers = (tab?: string): boolean => (tab ? state.tabStickers?.[tab] : undefined) ?? state.coverStickers !== false

export function setCoverStickers(on: boolean): void {
  apply({ ...state, coverStickers: on })
}

/** Flipping a tab's stickers from the tab: the default's own setting clears it, so it follows the default again. */
export function flipTabStickers(tab: string, on: boolean): void {
  const own = { ...state.tabStickers }
  if (on === coverStickers()) delete own[tab]
  else own[tab] = on
  apply({ ...state, tabStickers: own })
}

/** Whether a tab's covers get stickers (or the default's, without one), re-rendering when it changes. */
export function useCoverStickers(tab?: string): boolean {
  const [on, setOn] = useState(() => coverStickers(tab))
  useEffect(() => {
    const changed = (): void => setOn(coverStickers(tab))
    changed()
    window.addEventListener(THEME_CHANGED_EVENT, changed)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, changed)
  }, [tab])
  return on
}

/** A tab's own layout (null: following the default), re-rendering when it changes. */
export function useTabView(tab: string): TabLayout | null {
  const [view, setView] = useState(() => tabView(tab))
  useEffect(() => {
    const on = (): void => setView(tabView(tab))
    on()
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [tab])
  return view
}

/** What fills the Shelf. */
export const shelfPicture = (): ShelfPicture => state.shelfPicture ?? 'art'

export function setShelfPicture(picture: ShelfPicture): void {
  apply({ ...state, shelfPicture: picture })
}

/** What fills the Shelf, re-rendering when it changes. */
export function useShelfPicture(): ShelfPicture {
  const [picture, setPicture] = useState(shelfPicture)
  useEffect(() => {
    const on = (): void => setPicture(shelfPicture())
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return picture
}

/** Switches the Shelf on or off for the theme in use. */
export function setShelf(on: boolean): void {
  if (state.id === 'slate') apply({ ...state, slate: { ...state.slate, home: on ? 'shelf' : 'rows' } })
  else apply({ ...state, pistonShelf: on })
}

/** The top of Home (Rows, or the Shelf where it's on and ES-DE has scraped), re-rendering when it changes. */
export function useHomeTop(): ThemeHome {
  const read = (): ThemeHome => (state.id === 'slate' ? shownHome(state.slate.home) : state.pistonShelf && esde ? 'shelf' : 'rows')
  const [top, setTop] = useState(read)
  useEffect(() => {
    const on = (): void => setTop(read())
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return top
}
