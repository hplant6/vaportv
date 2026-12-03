import { useSyncExternalStore } from 'react'
import type { BackdropQuality, PanelEffects } from '../../shared/performance'

// Settings → Performance's Backdrop quality and Panel effects, for the renderer: read once at
// start and again when Performance changes them. The backdrops read the quality as they start (App
// starts them again when it changes); simple panel effects drop the lit 3D panels (LivingPanels,
// DialogPanels) and, through `effects-simple` on the page, every frosted-glass blur.

/** Performance fires this after changing either. */
export const PERFORMANCE_CHANGED_EVENT = 'steamtv:performance'

let quality: BackdropQuality = 'full'
let effects: PanelEffects = 'full'
const listeners = new Set<() => void>()

function load(): void {
  window.steamtv.getSettings().then((s) => {
    quality = s.backdropQuality
    effects = s.panelEffects
    document.documentElement.classList.toggle('effects-simple', effects === 'simple')
    for (const listener of listeners) listener()
  })
}
let started = false
function subscribe(listener: () => void): () => void {
  if (!started) {
    started = true
    load()
    window.addEventListener(PERFORMANCE_CHANGED_EVENT, load)
  }
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useBackdropQuality = (): BackdropQuality => useSyncExternalStore(subscribe, () => quality)
export const usePanelEffects = (): PanelEffects => useSyncExternalStore(subscribe, () => effects)

/** Live backdrops at most this many frames a second (Light: 30). */
export const backdropFpsCap = (): number => (quality === 'light' ? 30 : Infinity)
/** What a backdrop's own resolution is scaled by (Light: 720p from 1080p). */
export const backdropScale = (): number => (quality === 'light' ? 2 / 3 : 1)
/** Whether a backdrop may draw at the screen's own pixels (4K on a 4K TV): Full only. */
export const backdropNative = (): boolean => quality === 'full'
