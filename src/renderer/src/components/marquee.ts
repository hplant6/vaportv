import * as THREE from 'three'
import { loadCardboardLogo } from './cardboardBox'

// An arcade cabinet's marquee, the lit sign over its screen (Henry 2026-12-13): the game's logo (what ES-DE calls its
// marquee, a logo on clear ground) glowing on a backlit panel tinted from the logo's own colours, or, for a game with
// none, the board's logo (MAME, NAOMI…) in white on a plain warm one.

const WIDTH = 1024

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    // The art scheme allows it (its pixels are read for the panel's colour).
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/** A logo's colour: the mean of its opaque pixels, or none when it has hardly any. */
function logoColour(img: HTMLImageElement): [number, number, number] | null {
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, size, size)
  const data = ctx.getImageData(0, 0, size, size).data
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    n++
  }
  return n > 20 ? [r / n, g / n, b / n] : null
}

/** As logoColour, none when its pixels can't be read. */
function safeColour(img: HTMLImageElement): [number, number, number] | null {
  try {
    return logoColour(img)
  } catch {
    return null
  }
}

/** The sign's picture, `aspect` wide to tall: the logo (else the board's), contained, glowing on its panel. */
export async function marqueeTexture(logoUrl: string | undefined, board: string, aspect: number): Promise<THREE.CanvasTexture> {
  const logo = logoUrl ? await loadImage(logoUrl) : null
  const art = logo ?? (await loadCardboardLogo(board))
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.max(8, Math.round(WIDTH / aspect))
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext('2d')!
  // The panel: the logo's colour, deep, brightest behind the middle as a lightbox's tubes make it, dark to its ends.
  const tint = (logo && safeColour(logo)) ?? [150, 92, 40]
  const deep = (k: number): string => `rgb(${tint.map((c) => Math.round(c * k)).join(',')})`
  const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.55)
  glow.addColorStop(0, deep(0.5))
  glow.addColorStop(0.55, deep(0.26))
  glow.addColorStop(1, deep(0.08))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  // A faint line across, top and bottom: the sign's frame.
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, Math.max(2, h * 0.05))
  ctx.fillRect(0, h - Math.max(2, h * 0.05), w, Math.max(2, h * 0.05))
  if (art) {
    const fit = Math.min((w * 0.86) / art.naturalWidth, (h * 0.82) / art.naturalHeight)
    const dw = art.naturalWidth * fit
    const dh = art.naturalHeight * fit
    ctx.save()
    ctx.shadowColor = logo ? deep(1.2) : 'rgba(255,214,150,0.9)'
    ctx.shadowBlur = h * 0.14
    ctx.drawImage(art, (w - dw) / 2, (h - dh) / 2, dw, dh)
    ctx.restore()
    // Drawn again, crisp over its own glow.
    ctx.drawImage(art, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
