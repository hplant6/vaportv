import { useEffect, useState } from 'react'
import type { BackdropStyle, ThemeId } from '../../shared/types'

// The app's look. The CSS side is tokens.css (:root is pistonTV, :root[data-theme='…'] another
// theme's changes); this is the rest: what WebGL draws (LivingPanels' cards and panels), which
// can't read CSS, and the choice itself, set on <html> as data-theme.

export const THEMES: { id: ThemeId; name: string; detail: string }[] = [
  { id: 'pistontv', name: 'pistonTV', detail: 'Warm charcoal and amber, lamp-lit' },
  { id: 'graphite', name: 'Graphite', detail: 'Cool greys and a quiet blue, plain type' }
]

type Ramp = [number, [number, number, number]][]

/** What LivingPanels draws, by theme: kept in step with tokens.css (--card-fill, --column-fill, --frost-stroke, --color-panel). */
export type PanelLook = {
  stops: Ramp
  columnStops: Ramp
  shine: [number, number, number]
  panelFill: [number, number, number, number]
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
  graphite: {
    stops: [
      [0, [0x25, 0x27, 0x2b]],
      [0.12, [0x1f, 0x21, 0x24]],
      [0.27, [0x18, 0x19, 0x1c]],
      [0.43, [0x11, 0x12, 0x14]],
      [0.6, [0x0d, 0x0e, 0x0f]],
      [0.78, [0x0a, 0x0a, 0x0b]],
      [1, [0x08, 0x08, 0x09]]
    ],
    columnStops: [
      [0, [0x2b, 0x2d, 0x31]],
      [0.25, [0x1a, 0x1b, 0x1d]],
      [0.5, [0x10, 0x11, 0x13]],
      [1, [0x10, 0x11, 0x13]]
    ],
    shine: [222, 228, 238],
    panelFill: [150, 157, 170, 0.08]
  }
}

/** Fired on window when the theme changes; detail is the ThemeId. */
export const THEME_CHANGED_EVENT = 'steamtv:theme'

// Remembered here too, so the first frame is already in the right colours (the config answers a moment later).
const STORE = 'vaportv.theme'

const known = (id: unknown): id is ThemeId => THEMES.some((t) => t.id === id)

let current: ThemeId = known(localStorage.getItem(STORE)) ? (localStorage.getItem(STORE) as ThemeId) : 'pistontv'

export const currentTheme = (): ThemeId => current

function apply(id: ThemeId): void {
  const changed = id !== current
  current = id
  localStorage.setItem(STORE, id)
  if (id === 'pistontv') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = id
  if (changed) window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: id }))
}

/**
 * Each theme's own backdrop. Choosing a theme brings its backdrop along, but only when the backdrop
 * in use is still the old theme's own: one you picked yourself stays.
 */
const THEME_BACKDROPS: Record<ThemeId, BackdropStyle> = { pistontv: 'studio', graphite: 'dotwave' }

/** Settings → General → Theme. */
export async function chooseTheme(id: ThemeId): Promise<void> {
  const was = current
  apply(id)
  await window.steamtv.theme.set(id)
  if (was === id) return
  const { style } = await window.steamtv.getBackdrop()
  if (style !== THEME_BACKDROPS[was]) return
  await window.steamtv.setBackdrop(THEME_BACKDROPS[id])
  if (id === 'graphite') await window.steamtv.setDotWave({ color: 'grey' })
  // SeaBackground's BACKDROP_CHANGED_EVENT (not imported, to keep three.js out of this early module).
  window.dispatchEvent(new Event('steamtv:backdrop-changed'))
}

apply(current)
window.steamtv?.theme?.get().then((id) => {
  if (known(id)) apply(id)
})

/** The theme in use, re-rendering when it changes. */
export function useTheme(): ThemeId {
  const [theme, setTheme] = useState(current)
  useEffect(() => {
    const on = (event: Event): void => setTheme((event as CustomEvent<ThemeId>).detail)
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  return theme
}
