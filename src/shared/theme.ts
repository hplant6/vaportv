// Themes and their options (Settings → Theme). pistonTV is fixed: the retro look, unchanged. Slate
// is the neutral theme, and its options are the look: each a style choice (colours, surfaces, type,
// how the cursor shows a card), never a change to menus or layout. Like Settings → Performance, a
// starting point (Glass, Tonal, Flat) sets every option at once, and changing any one makes it Custom.
// The starting point isn't stored: it's whichever one the options match.
//
// Each theme keeps its own options (config.themeOptions[theme]), so switching themes and back
// brings back what you'd set.

export type ThemeId = 'pistontv' | 'slate'

export type ThemeBase = 'black' | 'graphite'
export type ThemeAccent = 'white' | 'blue' | 'mint' | 'amber' | 'rose'
/** Glass: frosted, see-through panels with a bright edge. Tonal: solid, slightly tinted greys. Flat: solid greys, no edges. */
export type ThemeSurface = 'glass' | 'tonal' | 'flat'
export type ThemeBlur = 'light' | 'medium' | 'strong'
export type ThemeCorners = 'sharp' | 'soft' | 'round'
export type ThemeFont = 'inter' | 'readex' | 'googlesans' | 'spartan'
/** How the cursor shows the card it's on. Lift: it grows and casts a deep shadow. Ring: a white outline round it. */
export type ThemeFocus = 'lift' | 'ring'
export type ThemeGrow = 'small' | 'medium' | 'large'
/** The top bar: pistonTV's curved shade (Lamp), the tabs in one frosted pill (Capsule, as on an Apple TV), or each tab a chip (Chips, as on a Google TV). */
export type ThemeNav = 'lamp' | 'capsule' | 'chips'
/** Card size: Roomy (bigger, fewer across), Standard (as designed), Compact (smaller, more across). */
export type ThemeDensity = 'roomy' | 'standard' | 'compact'
/** The top of Home: Recents as a row (Rows), or the selected game's art in a band above it (Shelf, as on an Apple TV). Hero (a Spotlight banner) was removed with the Spotlight (Henry, 2026-12-11): a saved one reads as the default. */
// Shelf needs high-resolution wide pictures, which most console games only have once something has
// scraped them: it's offered only where ES-DE has scraped data (its fanart, logos and descriptions;
// renderer theme.ts useEsde), and a saved 'shelf' is read as the starting point's anywhere else.
export type ThemeHome = 'rows' | 'shelf'
/** A card's title under it: always, or only on the card the cursor is on. */
export type ThemeTitles = 'always' | 'focused'

export interface ThemeOptions {
  // Colour
  base: ThemeBase
  accent: ThemeAccent
  // Surfaces
  surface: ThemeSurface
  blur: ThemeBlur
  corners: ThemeCorners
  // Text
  font: ThemeFont
  capitals: boolean
  // Selection
  focus: ThemeFocus
  grow: ThemeGrow
  tilt: boolean
  // Titles
  titles: ThemeTitles
  ghostTitles: boolean
  // Top bar
  nav: ThemeNav
  // Layout
  density: ThemeDensity
  home: ThemeHome
}

export const THEME_OPTION_KEYS: (keyof ThemeOptions)[] = ['base', 'accent', 'surface', 'blur', 'corners', 'font', 'capitals', 'focus', 'grow', 'tilt', 'titles', 'ghostTitles', 'nav', 'density', 'home']

export type ThemeStyle = 'glass' | 'tonal' | 'flat'
export const THEME_STYLES: ThemeStyle[] = ['glass', 'tonal', 'flat']

/** Slate's starting points: Glass (as on an Apple TV), Tonal (as on a Google TV), Flat (black and white). */
export const SLATE_STYLES: Record<ThemeStyle, ThemeOptions> = {
  glass: {
    base: 'black',
    accent: 'white',
    surface: 'glass',
    blur: 'medium',
    corners: 'round',
    font: 'inter',
    capitals: false,
    focus: 'lift',
    grow: 'large',
    tilt: true,
    titles: 'focused',
    ghostTitles: false,
    nav: 'capsule',
    density: 'roomy',
    home: 'rows'
  },
  tonal: {
    base: 'graphite',
    accent: 'blue',
    surface: 'tonal',
    blur: 'medium',
    corners: 'soft',
    font: 'readex',
    capitals: false,
    focus: 'ring',
    grow: 'small',
    tilt: false,
    titles: 'always',
    ghostTitles: false,
    nav: 'chips',
    density: 'standard',
    home: 'rows'
  },
  flat: {
    base: 'black',
    accent: 'white',
    surface: 'flat',
    blur: 'medium',
    corners: 'round',
    font: 'spartan',
    capitals: false,
    focus: 'lift',
    grow: 'medium',
    tilt: true,
    titles: 'always',
    ghostTitles: false,
    nav: 'lamp',
    density: 'standard',
    home: 'rows'
  }
}

/** Slate as it first appears. */
export const SLATE_DEFAULT: ThemeOptions = SLATE_STYLES.glass

/** The starting point these options make up, or 'custom'. */
export function styleFor(options: ThemeOptions): ThemeStyle | 'custom' {
  return THEME_STYLES.find((style) => THEME_OPTION_KEYS.every((key) => SLATE_STYLES[style][key] === options[key])) ?? 'custom'
}

/** Every value each option can take. */
export const THEME_CHOICES: { [K in keyof ThemeOptions]: readonly ThemeOptions[K][] } = {
  base: ['black', 'graphite'],
  accent: ['white', 'blue', 'mint', 'amber', 'rose'],
  surface: ['glass', 'tonal', 'flat'],
  blur: ['light', 'medium', 'strong'],
  corners: ['sharp', 'soft', 'round'],
  font: ['inter', 'readex', 'googlesans', 'spartan'],
  capitals: [false, true],
  focus: ['lift', 'ring'],
  grow: ['small', 'medium', 'large'],
  tilt: [true, false],
  titles: ['always', 'focused'],
  ghostTitles: [false, true],
  nav: ['lamp', 'capsule', 'chips'],
  density: ['roomy', 'standard', 'compact'],
  home: ['rows', 'shelf']
}

/** Slate's options from what's saved: anything missing or no longer offered takes the default. */
export function slateOptions(saved: Partial<ThemeOptions> | undefined): ThemeOptions {
  const out = { ...SLATE_DEFAULT }
  if (!saved) return out
  for (const key of THEME_OPTION_KEYS) {
    const value = saved[key]
    if ((THEME_CHOICES[key] as readonly unknown[]).includes(value)) (out as Record<string, unknown>)[key] = value
  }
  return out
}
