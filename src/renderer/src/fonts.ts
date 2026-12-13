// Marvin Visions Big (Atelier Triay; licensed to Henry for pistonTV, not in the public repo: see
// scripts/private-assets.mjs) for headings, tabs and the clock, when the build has it: Bold for the
// header bar, the clock and every title, DemiBold for buttons. It's loaded here rather than in CSS
// so a build without it just keeps the free fonts (tokens.css lists them after it). <html> gets
// "licensed-display" once the Bold is in.

const fileUrl = (name: string): string => new URL(`private/${name}`, document.baseURI).toString()

const bold = new FontFace('Marvin Visions', `url("${fileUrl('display.woff2')}") format("woff2")`, {
  weight: '700 900',
  display: 'swap'
})
// Only two weights are ever drawn (Henry 2026-12-13: "anywhere that isn't the bold or demi-bold … switch it to
// bold"): DemiBold 600 for buttons, Bold for everything else. Text asking for a lighter weight (Regular titles,
// setup cards, the case spines' canvas labels) gets the Bold file too, rather than the Regular or Medium cut.
new FontFace('Marvin Visions', `url("${fileUrl('display.woff2')}") format("woff2")`, { weight: '100 549', display: 'swap' }).load().then(
  (loaded) => document.fonts.add(loaded),
  () => {}
)
new FontFace('Marvin Visions', `url("${fileUrl('display-demibold.otf')}") format("opentype")`, { weight: '550 650', display: 'swap' }).load().then(
  (loaded) => document.fonts.add(loaded),
  () => {}
)

bold.load().then(
  (loaded) => {
    document.fonts.add(loaded)
    document.documentElement.classList.add('licensed-display')
  },
  () => {}
)
