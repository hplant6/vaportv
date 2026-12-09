# Theme options: plan

Status: 2026-12-09. Phases 1, 2 (style options) and 4 (Settings → Theme) are built; see "Decided" below.

## Decided (Henry, 2026-12-09)

- One new theme, **Slate** (was Mono), with starting points **Glass** (Apple TV look), **Tonal**
  (Google TV look) and **Flat** (the black-and-white League Spartan look). Changing any option makes it Custom.
- **Style only, no structure:** no top-bar restyle into capsule or chips, no hero or top shelf. The left
  side bar stays, for consistency with pistonTV. pistonTV itself stays as it is, with no options.
- Fonts: Inter (Glass), Google Sans Flex (Tonal; OFL since 2025, shipped unmodified as its trademark terms
  require), League Spartan (Flat).
- Shelf and hero: later.

Built: shared/theme.ts (options, starting points, validation), theme.ts (applied as data-* on <html>),
slate.css (one block per option), Settings → Theme (ThemeSettings.tsx), config `themeOptions.slate`.
Not yet: text size, a gloss on the lifted card, glass shading in LivingPanels, music album cards and
wide cards under "titles under the cursor".

## Goal

The new theme (Mono today) should be able to look like a current Apple TV or Google TV home screen,
through options rather than a fixed look. Those options will be offered in Settings → Theme. Switching
between pistonTV and the new theme must be clean: each theme keeps its own choices, and nothing one
theme sets leaks into the other.

What the targets look like (tvOS 27 changed little visually, so tvOS 26's redesign is the reference;
Android TV 16 restyled Settings, not the home screen):

| | Apple TV (tvOS 26/27) | Google TV (Android TV 16) |
|---|---|---|
| Surfaces | Frosted, translucent glass with a bright edge ("Liquid Glass") | Solid, tonal fills (Material 3 surfaces), no glass |
| Focus | The card lifts and grows, with a soft shadow, a moving specular gloss and parallax tilt | A white outline ring round the card, a small grow, no tilt |
| Titles | Under a card only while it's focused | Under every card, or on the focused one |
| Navigation | Top tab bar: words in a frosted capsule, the current one on a white pill | Top chips (For you, Apps, Library) beside a profile and search; settings on the right |
| Top of Home | "Top shelf": the focused app's full-bleed art behind the first row | A large hero carousel of featured items |
| Type | SF Pro (not licensable): use Inter or a similar grotesque | Google Sans (check its licence) or Roboto Flex |
| Colour | Black and white; the accent is white | Dark tonal greys with one Material accent colour |

Before building the look-specific parts, Henry to grab reference screenshots from real devices, since
the reports disagree on the details.

## Model

A theme is a **preset**: a complete set of option values. What you change is stored **per theme** as
overrides on top of its preset.

```ts
type ThemeOptions = {
  colour:  { base: 'black' | 'graphite' | 'charcoal'; accent: 'white' | 'amber' | 'blue' | …; contrast: 'normal' | 'high' }
  surface: { style: 'flat' | 'glass' | 'tonal' | 'lit'; blur: 0–40; edge: boolean; shadows: boolean; radius: 'sharp' | 'soft' | 'round' }
  type:    { family: 'spartan' | 'inter' | 'marvin' | …; case: 'title' | 'upper'; weight: 'regular' | 'bold'; scale: 1 | 1.15 | 1.3 }
  focus:   { style: 'lift' | 'ring' | 'glow' | 'pill'; grow: 1.04–1.12; tilt: 'off' | 'subtle' | 'full'; gloss: boolean }
  nav:     { style: 'lamp' | 'capsule' | 'chips'; corners: 'show' | 'hide' }
  layout:  { titles: 'always' | 'focused' | 'never'; ghostTitles: boolean; cardShape: 'poster' | 'landscape'; density: 'roomy' | 'normal' | 'dense' }
  home:    { top: 'rows' | 'shelf' | 'hero' }
  scene:   { backdrop: BackdropStyle; dim: 0–1; motion: 'full' | 'calm' | 'off' }
}
```

Config: `theme: ThemeId` (as now) and `themeOverrides: { [ThemeId]: Partial<ThemeOptions> }`.
What's shown is `preset ⊕ overrides[theme]`.

- **Switching is clean.** Choosing a theme only changes `theme`. Its own overrides come back as you left
  them, and the other theme's overrides are untouched.
- **Reset** clears overrides: per option, per section, or the whole theme.
- **Starting points.** The new theme gets one-press starting points that write a block of overrides:
  "Glass" (the Apple TV look) and "Tonal" (the Google TV look). Use those names in the UI: not "tvOS" or
  "Google TV", which are other companies' marks.
- **Where options apply.** theme.ts resolves the options and applies them two ways:
  - Structural choices become attributes on `<html>`: `data-surface`, `data-focus`, `data-nav`,
    `data-titles`, `data-home`.
  - Continuous values become CSS custom properties: radius, `--focus-scale`, blur, accent RGB, type scale.

  tokens.css then holds one block per variant (`[data-surface='glass'] { … }`), not per theme. The
  `[data-theme='mono']` block today becomes Mono's preset values. pistonTV's preset reproduces today's
  look exactly.
- **WebGL.** LivingPanels follows `surface.style`: lit for pistonTV, off for flat and tonal, and glass
  as a new shading if worth it. The Terminal and the other apps keep reading tokens, so they follow
  automatically.

## Settings → Theme (the menu, soon)

1. **Theme**: pistonTV / Mono (later more). With Mono: "Start from: Glass / Tonal / Flat".
2. **Colour**: Background, Accent, High contrast.
3. **Surfaces**: Style, Blur, Edge highlight, Shadows, Corners.
4. **Text**: Font, Capitals, Weight, Size (also an accessibility win).
5. **Selection**: Style, How much it grows, Tilt, Gloss.
6. **Top bar**: Style, Corner info (weather, clock, CPU).
7. **Layout**: Titles under cards, Faint title copies, Card shape, Density.
8. **Home**: Top of Home (rows / shelf / hero).
9. **Backdrop & motion**: Backdrop, Dim, Motion.
10. **Reset this theme**.

Each row is a RowSelect and applies live as you move, so you see it before leaving Settings. pistonTV
shows the same sections, so a pistonTV owner can, say, turn the glow off.

## Phases

1. **Engine, no new looks.** ThemeOptions, presets, overrides, resolve and apply, config migration
   (`theme` stays; 'graphite' → mono). Move today's Mono tokens into option variants. Check: pistonTV
   screenshots match from before to after, pixel for pixel at a pinned time; Mono looks as it does now.
2. **The variants the two looks need**, each behind its option:
   - glass surfaces (blur + edge on cards, bars and panels)
   - focus: lift + shadow + gloss + tilt (scrollTilt and --focus-motion are there already), and ring
   - titles on focus only
   - type scale
   - radius
   - Inter as a second free font for the Glass look
3. **Top bar styles**: the capsule tab bar (current tab on a white pill, like Mono's cursor pill but
   for the active tab), and chips. This is NavBar's SVG shade and layout, so it's the biggest single
   piece.
4. **Settings → Theme** with all the sections above, live preview, Reset.
5. **Home top**: the shelf (the focused card's art full-bleed behind row 1) and the hero carousel. New
   components; the most work, and optional for the first release.

Phases 1–2 and 4 make a theme you can tune; 3 and 5 are what make it read as Apple TV or Google TV at a
glance.

## Open questions for Henry

- One new theme with Glass and Tonal starting points (proposed), or two separate themes?
- Is Mono's name staying once it can be glass?
- The left navigation rail (older Android TV): skip? Proposed: skip; Google TV uses top chips.
- Top shelf / hero in the first release, or later?
- Fonts: Inter for Glass; for Tonal, Google Sans if its licence allows bundling, else Roboto Flex.
  League Spartan stays a choice in Text.
- Bricolage Grotesque (small text) still isn't bundled: bundle it before release, whatever happens here.

## Menu options, round 2 (built 2026-12-09)

- **Top bar** (Curve / Capsule / Chips): Glass → Capsule, Tonal → Chips, Flat → Curve.
- **Layout → Card size** (Roomy / Standard / Compact): carousel cards a size up or down, grids a column fewer or more. Glass → Roomy.
- **Layout → Top of Home** (Rows / Shelf / Hero): Shelf = the selected game's art behind the top of Home (Apple TV); Hero = Recents as a Spotlight banner (Google TV). Glass → Shelf, Tonal → Hero, Flat → Rows.
- Still open: the Shelf looks soft for games with no wide hero art (console games); later we could use screenshots or fanart there.

## Shelf: parked until screen scraping (Henry, 2026-12-09)

Top of Home → Shelf is built but **not offered**: most console games have no high-resolution wide
picture for it (libretro screenshots are 256–640px; box art has to be cropped and blurred). The code
stays: `HomeShelf` in Home.tsx, `ShelfCaption` in Spotlight.tsx (logo or name + console · played ·
playtime, centred in the band), the `.home-shelf-*`/`.shelf-*` CSS, and `'shelf'` in `ThemeHome`.

**To bring it back** once a screen scraper (e.g. ScreenScraper.fr) brings in high-res screenshots /
fanart: feed that art into `spotlightDetails` (main/spotlight.ts) ahead of the libretro snap, add
`'shelf'` back to `THEME_CHOICES.home` (shared/theme.ts) and the HOMES list (ThemeSettings.tsx), and
consider making it Glass's starting point again. The libretro screenshot fallback
(main/library/libretroSnaps.ts) stays live for Hero and the tabs' Spotlight sections meanwhile.

## Theme defaults: backdrops (Henry, 2026-12-09)

Each theme starts with its own backdrop (`THEME_BACKDROPS`, renderer theme.ts): pistonTV → Studio,
Slate → Gradient Drift. Switching themes swaps the backdrop only while the current one is still the
old theme's own; a backdrop you picked yourself stays.
