// Marvin Visions Big (Atelier Triay; licensed to Henry for pistonTV, not in the public repo: see
// scripts/private-assets.mjs) for headings, tabs and the clock, when the build has it: Bold for the
// header bar and the clock, Light for windows' titles, DemiBold for buttons, Regular for
// other titles. It's loaded here rather than in CSS
// so a build without it just keeps the free fonts (tokens.css lists them after it). <html> gets
// "licensed-display" once the Bold is in; without the Regular, lighter weights fall back to the
// Bold (never a faked weight).

const fileUrl = (name: string): string => new URL(`private/${name}`, document.baseURI).toString()

const bold = new FontFace('Marvin Visions', `url("${fileUrl('display.woff2')}") format("woff2")`, {
  weight: '700 900',
  display: 'swap'
})
// The other weights: Regular 400 (titles outside the header), Medium 500 (windows' and panes'
// titles; they were Light until 2026-12-05), DemiBold 600 (buttons).
for (const [file, weight] of [
  ['display-regular.otf', '100 450'],
  ['display-medium.otf', '451 549'],
  ['display-demibold.otf', '550 650']
] as const) {
  new FontFace('Marvin Visions', `url("${fileUrl(file)}") format("opentype")`, { weight, display: 'swap' }).load().then(
    (loaded) => document.fonts.add(loaded),
    () => {}
  )
}

bold.load().then(
  (loaded) => {
    document.fonts.add(loaded)
    document.documentElement.classList.add('licensed-display')
  },
  () => {}
)
