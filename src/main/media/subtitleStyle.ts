// How subtitles look in the mpv player (Henry, 2026-12-11): a font, and what's behind the words. Picked in
// the player's Audio & subtitles menu (its Style column) and remembered for every film. Pure: the mpv
// properties come back for externalPlayer.ts to set.

export type SubtitleBackground = 'bar' | 'shadow' | 'outline'

export interface SubtitleStyle {
  /** An id from SUBTITLE_FONTS. */
  font: string
  background: SubtitleBackground
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = { font: 'theme', background: 'bar' }

/**
 * The fonts: pistonTV's own, then Google fonts known for reading well at a distance, sans then serif.
 * `family` is the name libass finds the file by (its weight is in the family name, as the files are
 * single weights; build/subtitle-fonts, TTFs: libass's FreeType may not read WOFF2). The theme's is the OSD's body font, filled in by the player.
 */
export const SUBTITLE_FONTS: { id: string; name: string; family?: string; file?: string }[] = [
  { id: 'theme', name: 'pistonTV' },
  { id: 'atkinson', name: 'Atkinson Hyperlegible', family: 'Atkinson Hyperlegible Next SemiBold', file: 'atkinson-hyperlegible-next-600.ttf' },
  { id: 'inter', name: 'Inter', family: 'Inter SemiBold', file: 'inter-600.ttf' },
  { id: 'lexend', name: 'Lexend', family: 'Lexend Medium', file: 'lexend-500.ttf' },
  { id: 'merriweather', name: 'Merriweather', family: 'Merriweather Light 18pt SemiBold', file: 'merriweather-600.ttf' },
  { id: 'source-serif', name: 'Source Serif', family: 'Source Serif 4 SemiBold', file: 'source-serif-4-600.ttf' },
  { id: 'literata', name: 'Literata', family: 'Literata SemiBold', file: 'literata-600.ttf' }
]

export const SUBTITLE_BACKGROUNDS: { id: SubtitleBackground; name: string }[] = [
  { id: 'bar', name: 'Black bar' },
  { id: 'shadow', name: 'Shadow' },
  { id: 'outline', name: 'Outline only' }
]

/** A saved style, made safe: an unknown font or background (a removed one, a hand edit) falls back to the default. */
export function subtitleStyleOf(saved: Partial<SubtitleStyle> | undefined): SubtitleStyle {
  return {
    font: SUBTITLE_FONTS.some((f) => f.id === saved?.font) ? saved!.font! : DEFAULT_SUBTITLE_STYLE.font,
    background: SUBTITLE_BACKGROUNDS.some((b) => b.id === saved?.background) ? saved!.background! : DEFAULT_SUBTITLE_STYLE.background
  }
}

/** The family libass should use for a font id (the theme's is passed in). */
export function subtitleFamily(font: string, themeFamily: string): string {
  return SUBTITLE_FONTS.find((f) => f.id === font)?.family ?? themeFamily
}

/**
 * mpv's subtitle properties for a style. Sizes are in mpv's 720p units. The bar's padding is its
 * outline size: libass pads the box by it on every side (it was mpv's 1.65, too tight at the ends of a
 * line, Henry). mpv's shadow colour is its back colour (one option), so a shadow and the bar are one
 * choice or the other.
 */
export function subtitleProperties(style: SubtitleStyle, themeFamily: string): [string, string][] {
  const font: [string, string] = ['sub-font', subtitleFamily(style.font, themeFamily)]
  switch (style.background) {
    case 'bar':
      // The outline's colour is clear: in box mode libass outlines the letters too, which thickened them.
      return [font, ['sub-border-style', 'background-box'], ['sub-back-color', '#9E000000'], ['sub-outline-size', '10'], ['sub-outline-color', '#00000000'], ['sub-shadow-offset', '0']]
    case 'shadow':
      return [font, ['sub-border-style', 'outline-and-shadow'], ['sub-outline-size', '0.6'], ['sub-outline-color', '#80000000'], ['sub-back-color', '#D0000000'], ['sub-shadow-offset', '3']]
    case 'outline':
      return [font, ['sub-border-style', 'outline-and-shadow'], ['sub-outline-size', '2.4'], ['sub-outline-color', '#FF000000'], ['sub-shadow-offset', '0']]
  }
}
