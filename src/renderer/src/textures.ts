// Licensed textures (scripts/private-assets.mjs copies them into private/, on Henry's builds only):
// each found one is handed to the CSS as a custom property, and the CSS shows nothing without it.
//
// --noise: Henry's paper texture ("cardboard-2", 800 px, seamless) as white fibres and black flecks
// on clear, laid over the empty cards' glass (app.css).

/**
 * The paper grain anywhere at all: the cards', the modals' boxes', and LivingPanels' panels'.
 * Off (Henry 2026-12-06, trying everything without it): true brings it all back.
 */
export const PAPER_GRAIN = false

const url = new URL('private/card-texture.webp', document.baseURI).href
const probe = new Image()
probe.onload = () => {
  document.documentElement.style.setProperty('--noise', `url("${url}")`)
  document.documentElement.classList.add('licensed-noise')
  faint()
}

/**
 * --noise-faint: the same, its specks already faded (the modals' grain, 0.38 × 0.9, less a quarter), so it can
 * be one more layer of a box's own background (no ::before to spare): the modals' boxes (tokens.css --grain-layer).
 */
function faint(): void {
  const canvas = document.createElement('canvas')
  canvas.width = probe.naturalWidth
  canvas.height = probe.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.globalAlpha = 0.257
  ctx.drawImage(probe, 0, 0)
  // A data: address (the page's content policy allows those for pictures, not blob:).
  document.documentElement.style.setProperty('--noise-faint', `url("${canvas.toDataURL('image/webp', 0.9)}")`)
}
if (PAPER_GRAIN) probe.src = url
