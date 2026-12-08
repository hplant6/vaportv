import type { ConsoleBackdropQuality, VisualizerPower } from './types'

// Settings → Performance: a game-style preset (made for a fast, average or slow computer) that
// sets every control below it, or Custom once one's changed by hand. The preset isn't stored:
// it's whichever one the controls match. pistonTV picks one for the machine on its first run.

export type PerformanceTier = 'fast' | 'average' | 'slow'
/** Live backdrops: full (as drawn; a 4K screen gets 4K where a backdrop can), balanced (at most 1080p), light (720p, 30 frames a second). */
export type BackdropQuality = 'full' | 'balanced' | 'light'
/** The lit 3D panels and frosted-glass blur (full), or flat panels (simple). */
export type PanelEffects = 'full' | 'simple'

export interface PerformanceValues {
  backdropQuality: BackdropQuality
  panelEffects: PanelEffects
  consoleBackdropQuality: ConsoleBackdropQuality
  musicVisualizerPower: VisualizerPower
  spinningConsoles: boolean
  /** The Studio backdrop's camera following your scrolling, and its dust (off: it holds still, drawn once). */
  studioMotion: boolean
}

export const PERFORMANCE_KEYS: (keyof PerformanceValues)[] = ['backdropQuality', 'panelEffects', 'consoleBackdropQuality', 'musicVisualizerPower', 'spinningConsoles', 'studioMotion']

export const PRESETS: Record<PerformanceTier, PerformanceValues> = {
  fast: { backdropQuality: 'full', panelEffects: 'full', consoleBackdropQuality: 'high', musicVisualizerPower: 'fast', spinningConsoles: true, studioMotion: true },
  average: { backdropQuality: 'balanced', panelEffects: 'full', consoleBackdropQuality: 'medium', musicVisualizerPower: 'fast', spinningConsoles: true, studioMotion: true },
  slow: { backdropQuality: 'light', panelEffects: 'simple', consoleBackdropQuality: 'low', musicVisualizerPower: 'slow', spinningConsoles: false, studioMotion: false }
}

export const TIERS: PerformanceTier[] = ['fast', 'average', 'slow']

/** The preset these controls make up, or 'custom'. */
export function presetFor(values: PerformanceValues): PerformanceTier | 'custom' {
  return TIERS.find((tier) => PERFORMANCE_KEYS.every((key) => PRESETS[tier][key] === values[key])) ?? 'custom'
}

/**
 * A guess at the machine, from its GPU's name (WebGL's renderer string), CPU threads and memory.
 * Fast: a gaming graphics card. Slow: software drawing, old Intel graphics, or little CPU or
 * memory. Anything else (a Steam Deck, recent integrated graphics, a GPU it doesn't know): average.
 */
export function classifyMachine({ renderer, cores, memoryGB }: { renderer: string; cores: number; memoryGB: number }): PerformanceTier {
  const gpu = renderer.toLowerCase()
  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic render/.test(gpu)) return 'slow'
  if (cores <= 4 || memoryGB < 6) return 'slow'
  if (/intel.*\bhd graphics\b|intel.*\buhd graphics [56]\d\d\b|intel.*\bhd \d{3,4}\b|mali|adreno|videocore|powervr/.test(gpu)) return 'slow'
  const discrete = /geforce (rtx|gtx (9[5-9]0|10[5-9]0|16\d0))|nvidia rtx|quadro rtx|radeon rx ?\d|radeon pro w|\barc a\d{3}|\barc b\d{3}/.test(gpu)
  if (discrete && cores >= 8 && memoryGB >= 12) return 'fast'
  return 'average'
}
