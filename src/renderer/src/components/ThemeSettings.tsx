import { useEffect, useState } from 'react'
import { styleFor, SLATE_STYLES, THEME_STYLES, type ThemeId, type ThemeOptions, type ThemeStyle } from '../../../shared/theme'
import { SelectRow } from '../music/LookOptions'
import { currentSlate, currentTheme, chooseTheme, type ListArt, setListArt, setSlate, setCoverStickers, setTabLayout, type TabLayout, useCoverStickers, THEME_CHANGED_EVENT, THEMES, useListArt, useTabLayout } from '../theme'
import { RowSelect } from './RowSelect'
import { ToggleRow } from './ToggleRow'

// Settings → Theme: the theme, and Slate's options, grouped as the model groups them (shared/theme.ts):
// a starting point that sets them all (Custom once one's changed), then Colour, Surfaces, Text,
// Top bar, Layout, Selection and Titles. Every change shows at once, so you see it before leaving.

const STYLE_NAMES: Record<ThemeStyle, { name: string; detail: string }> = {
  glass: { name: 'Glass', detail: 'Frosted, see-through panels; the card under the cursor lifts and tilts' },
  tonal: { name: 'Tonal', detail: 'Solid, softly tinted panels; a ring round the card under the cursor' },
  flat: { name: 'Flat', detail: 'Solid black and greys, in League Spartan' }
}

type Choices<K extends keyof ThemeOptions> = { id: ThemeOptions[K] & string; name: string }[]

const BASES: Choices<'base'> = [
  { id: 'black', name: 'Black' },
  { id: 'graphite', name: 'Graphite' }
]
const ACCENTS: Choices<'accent'> = [
  { id: 'white', name: 'White' },
  { id: 'blue', name: 'Blue' },
  { id: 'mint', name: 'Mint' },
  { id: 'amber', name: 'Amber' },
  { id: 'rose', name: 'Rose' }
]
const SURFACES: Choices<'surface'> = [
  { id: 'glass', name: 'Glass' },
  { id: 'tonal', name: 'Tonal' },
  { id: 'flat', name: 'Flat' }
]
const BLURS: Choices<'blur'> = [
  { id: 'light', name: 'Light' },
  { id: 'medium', name: 'Medium' },
  { id: 'strong', name: 'Strong' }
]
const CORNERS: Choices<'corners'> = [
  { id: 'sharp', name: 'Sharp' },
  { id: 'soft', name: 'Soft' },
  { id: 'round', name: 'Round' }
]
const FONTS: Choices<'font'> = [
  { id: 'inter', name: 'Inter' },
  { id: 'readex', name: 'Readex Pro' },
  { id: 'googlesans', name: 'Google Sans Flex' },
  { id: 'spartan', name: 'League Spartan' }
]
const FOCUSES: Choices<'focus'> = [
  { id: 'lift', name: 'Lift' },
  { id: 'ring', name: 'Ring' }
]
const GROWS: Choices<'grow'> = [
  { id: 'small', name: 'A little' },
  { id: 'medium', name: 'Some' },
  { id: 'large', name: 'A lot' }
]
const NAVS: Choices<'nav'> = [
  { id: 'lamp', name: 'Curve' },
  { id: 'capsule', name: 'Capsule' },
  { id: 'chips', name: 'Chips' }
]
const DENSITIES: Choices<'density'> = [
  { id: 'roomy', name: 'Roomy' },
  { id: 'standard', name: 'Standard' },
  { id: 'compact', name: 'Compact' }
]
const TITLES: Choices<'titles'> = [
  { id: 'always', name: 'Always' },
  { id: 'focused', name: 'Under the cursor' }
]

const STICKERS: { on: boolean; name: string; detail: string }[] = [
  { on: true, name: 'On', detail: 'A badge and its price on games’ covers. A tab’s Filters can set its own' },
  { on: false, name: 'Off', detail: 'Covers as printed. Blank cases keep their stickers' }
]

const TAB_LAYOUTS: { id: TabLayout; name: string; detail: string }[] = [
  { id: 'sections', name: 'Sections', detail: 'Rows and grids down the page, the lists in a bar on the left' },
  { id: 'list', name: 'List', detail: 'One list of names, the selected game large with its art; left: lists, right: filters' }
]

/** What list view shows on its right. */
const LIST_ARTS: { id: ListArt; name: string; detail: string }[] = [
  { id: 'both', name: 'Video and poster art', detail: 'The game’s box, with its gameplay video in front' },
  { id: 'video', name: 'Video', detail: 'Its gameplay video (from ES-DE), larger' },
  { id: 'poster', name: 'Poster art', detail: 'The game’s box on its own' },
  { id: 'screenshot', name: 'Screenshot', detail: 'A still of the game in play, larger' }
]

/** Settings → Theme. */
export function ThemeSettings() {
  const [theme, setTheme] = useState(currentTheme)
  const [options, setOptions] = useState(currentSlate)
  const layout = useTabLayout()
  const stickers = useCoverStickers()
  const art = useListArt()
  useEffect(() => {
    // Slate's saved options arrive a moment after start.
    const on = (): void => {
      setTheme(currentTheme())
      setOptions(currentSlate())
    }
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])

  const pickTheme = (id: ThemeId): void => {
    if (id === theme) return
    setTheme(id)
    void chooseTheme(id)
  }
  const style = styleFor(options)
  const pickStyle = (next: ThemeStyle): void => {
    if (style === next) return
    setOptions(SLATE_STYLES[next])
    setSlate(SLATE_STYLES[next])
  }
  const set = <K extends keyof ThemeOptions>(key: K, value: ThemeOptions[K]): void => {
    if (options[key] === value) return
    const next = { ...options, [key]: value }
    setOptions(next)
    setSlate(next)
  }
  const select = <K extends keyof ThemeOptions>(key: K, name: string, detail: string, choices: Choices<K>) => (
    <SelectRow name={name} detail={detail}>
      <RowSelect id={`theme-${key}`} label={name} value={options[key] as ThemeOptions[K] & string} options={choices} onPick={(value) => set(key, value)} />
    </SelectRow>
  )
  const toggle = (key: 'capitals' | 'tilt' | 'ghostTitles', label: string, onDetail: string, offDetail: string) => (
    <ToggleRow label={label} detail={options[key] ? onDetail : offDetail} on={options[key]} onToggle={() => set(key, !options[key])} />
  )

  return (
    <>
      <div className="settings-group">
        <h3 className="settings-heading display">Theme</h3>
        <div className="setting-list" data-focus-memory="settings-theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={`setting-row${theme === t.id ? ' on' : ''}`}
              tabIndex={-1}
              role="radio"
              aria-checked={theme === t.id}
              data-focusable=""
              data-select-sound="move"
              onClick={() => pickTheme(t.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">{t.name}</span>
              <span className="setting-detail">{t.detail}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Either theme: the game tabs as stacked sections with the left bar, or as one list (list view),
          and in List, what shows on its right. */}
      <div className="settings-group">
        <h3 className="settings-heading display">Layout</h3>
        <p className="settings-help">The default for every tab. Any tab can have its own in Settings → Tabs → View.</p>
        <div className="setting-list" data-focus-memory="settings-theme-tabs">
          {TAB_LAYOUTS.map((l) => (
            <button
              key={l.id}
              className={`setting-row${layout === l.id ? ' on' : ''}`}
              tabIndex={-1}
              role="radio"
              aria-checked={layout === l.id}
              data-focusable=""
              data-select-sound="move"
              onClick={() => setTabLayout(l.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">{l.name}</span>
              <span className="setting-detail">{l.detail}</span>
            </button>
          ))}
        </div>
        {layout === 'list' && (
          <>
            <h3 className="settings-heading display">Game art</h3>
            <div className="setting-list" data-focus-memory="settings-theme-art">
              {LIST_ARTS.map((a) => (
                <button
                  key={a.id}
                  className={`setting-row${art === a.id ? ' on' : ''}`}
                  tabIndex={-1}
                  role="radio"
                  aria-checked={art === a.id}
                  data-focusable=""
                  data-select-sound="move"
                  onClick={() => setListArt(a.id)}
                >
                  <span className="radio" aria-hidden="true" />
                  <span className="setting-name display">{a.name}</span>
                  <span className="setting-detail">{a.detail}</span>
                </button>
              ))}
            </div>
            {/* Henry's stickers on games' own covers (a badge and its price): the default; each tab's Filters can differ. */}
            <h3 className="settings-heading display">Stickers</h3>
            <div className="setting-list" data-focus-memory="settings-theme-stickers">
              {STICKERS.map((o) => (
                <button
                  key={String(o.on)}
                  className={`setting-row${stickers === o.on ? ' on' : ''}`}
                  tabIndex={-1}
                  role="radio"
                  aria-checked={stickers === o.on}
                  data-focusable=""
                  data-select-sound="move"
                  onClick={() => setCoverStickers(o.on)}
                >
                  <span className="radio" aria-hidden="true" />
                  <span className="setting-name display">{o.name}</span>
                  <span className="setting-detail">{o.detail}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {theme === 'slate' && (
        <>
          <div className="settings-group">
            <h3 className="settings-heading display">Start from</h3>
            <p className="settings-help">Sets everything below at once. Change any one of them and it’s Custom.</p>
            <div className="setting-list" data-focus-memory="settings-theme-style">
              {THEME_STYLES.map((s) => (
                <button
                  key={s}
                  className={`setting-row${style === s ? ' on' : ''}`}
                  tabIndex={-1}
                  role="radio"
                  aria-checked={style === s}
                  data-focusable=""
                  data-select-sound="move"
                  onClick={() => pickStyle(s)}
                >
                  <span className="radio" aria-hidden="true" />
                  <span className="setting-name display">{STYLE_NAMES[s].name}</span>
                  <span className="setting-detail">{STYLE_NAMES[s].detail}</span>
                </button>
              ))}
              {style === 'custom' && (
                <div className="setting-row on custom-preset" aria-current="true">
                  <span className="radio" aria-hidden="true" />
                  <span className="setting-name display">Custom</span>
                  <span className="setting-detail">Your own mix, below: pick one above to go back to it</span>
                </div>
              )}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Colour</h3>
            <div className="setting-list" data-focus-memory="settings-theme-colour">
              {select('base', 'Background', 'Behind everything', BASES)}
              {select('accent', 'Accent', 'The cursor, the tab under it, and highlights', ACCENTS)}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Surfaces</h3>
            <div className="setting-list" data-focus-memory="settings-theme-surfaces">
              {select('surface', 'Panels and cards', 'Glass: see-through. Tonal: solid, tinted. Flat: solid grey', SURFACES)}
              {options.surface === 'glass' && select('blur', 'Blur', 'How much glass blurs what’s behind it', BLURS)}
              {select('corners', 'Corners', 'Of cards, tiles and panels', CORNERS)}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Text</h3>
            <div className="setting-list" data-focus-memory="settings-theme-text">
              {select('font', 'Font', 'Every title, tab, label and the clock', FONTS)}
              {toggle('capitals', 'Capitals', 'Titles and tabs in capitals', 'Titles and tabs as written')}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Top bar</h3>
            <div className="setting-list" data-focus-memory="settings-theme-topbar">
              {select('nav', 'Style', 'Curve: the bar’s curved shade. Capsule: the tabs in one frosted pill. Chips: each tab its own', NAVS)}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Layout</h3>
            <div className="setting-list" data-focus-memory="settings-theme-layout">
              {select('density', 'Card size', 'Roomy: bigger cards, fewer across. Compact: smaller, more across', DENSITIES)}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Selection</h3>
            <div className="setting-list" data-focus-memory="settings-theme-selection">
              {select('focus', 'Style', 'Lift: the card rises, with a deep shadow. Ring: an outline round it', FOCUSES)}
              {select('grow', 'Grow', 'How much bigger the card under the cursor gets', GROWS)}
              {toggle('tilt', 'Tilt', 'The card under the cursor leans as you move', 'Cards stay flat')}
            </div>
          </div>

          <div className="settings-group">
            <h3 className="settings-heading display">Titles</h3>
            <div className="setting-list" data-focus-memory="settings-theme-titles">
              {select('titles', 'Under cards', 'A game’s or video’s name under its art', TITLES)}
              {toggle('ghostTitles', 'Faint copies', 'A big faint copy of a title behind it', 'One of each title')}
            </div>
          </div>
        </>
      )}
    </>
  )
}
