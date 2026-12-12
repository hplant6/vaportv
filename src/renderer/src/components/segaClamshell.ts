import * as THREE from 'three'
import { paintBack, type KeepCase } from './keepCase'

// The Genesis / Mega Drive's plastic clamshell (Henry 2026-12-11, from photos of an empty one; no holes, slots or
// hang tab): square-cornered black plastic, flat front, the cover printed edge to edge under the clear outer
// sleeve. The open right edge (the one that's seen): the front half black, the seam, the back half a lighter
// grey a little inset, a small latch at the middle. The left edge is the spine: black, the title down it.

/** The systems in this case. */
const SYSTEMS = new Set(['genesis', 'megadrive', 'megadrivejp', 'sega32x'])

export function isClamshell(platform: string): boolean {
  return SYSTEMS.has(platform)
}

/** A real case is about 133 × 190 mm, and about 28 mm deep: two DVD cases (Henry). */
export const CLAMSHELL_ASPECT = 133 / 190
const DEPTH = 28 / 190
/** The front half's share of the depth (the lid), the rest the back half. */
const LID = 0.46

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return [canvas, canvas.getContext('2d')!]
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** The cover cropped to the case's shape, centred (most Genesis covers are close to it already). */
function paintFront(image: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const dw = image.naturalWidth * scale
  const dh = image.naturalHeight * scale
  ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh)
  // The clear sleeve over it: a faint sheen down from the top left.
  const g = ctx.createLinearGradient(0, 0, w * 0.6, h * 0.6)
  g.addColorStop(0, 'rgba(255,255,255,0.08)')
  g.addColorStop(0.5, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  return canvas
}

/** The open edge, front to the left of the canvas (it's seen from the right, the front nearest the viewer). */
function paintOpenEdge(w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  const lid = w * LID
  // The lid's edge: black plastic.
  ctx.fillStyle = '#121213'
  ctx.fillRect(0, 0, lid, h)
  // The back half: lighter grey, shaded at the seam where it sits in from the lid.
  const back = ctx.createLinearGradient(lid, 0, w, 0)
  back.addColorStop(0, '#2a2a2c')
  back.addColorStop(0.18, '#4a4a4d')
  back.addColorStop(1, '#3a3a3c')
  ctx.fillStyle = back
  ctx.fillRect(lid, 0, w - lid, h)
  // The seam.
  ctx.fillStyle = '#050505'
  ctx.fillRect(lid - 2, 0, 4, h)
  // A thin catch of light along the lid's front corner.
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(0, 0, 2, h)
  // The latch: a small black tab across the seam at the middle.
  const lh = h * 0.06
  ctx.fillStyle = '#0c0c0d'
  ctx.fillRect(lid - w * 0.2, (h - lh) / 2, w * 0.34, lh)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(lid - w * 0.2, (h - lh) / 2, w * 0.34, 2)
  return canvas
}

/** The spine: black, the title running down it. */
function paintSpine(title: string, w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  ctx.fillStyle = '#121213'
  ctx.fillRect(0, 0, w, h)
  const body = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif'
  ctx.save()
  ctx.translate(w / 2, h * 0.06)
  ctx.rotate(Math.PI / 2)
  ctx.fillStyle = '#e8e6e1'
  ctx.textBaseline = 'middle'
  let size = Math.round(w * 0.42)
  ctx.font = `600 ${size}px ${body}`
  while (size > 10 && ctx.measureText(title).width > h * 0.88) ctx.font = `600 ${(size -= 2)}px ${body}`
  ctx.fillText(title, 0, 0)
  ctx.restore()
  return canvas
}

/** A Genesis game's clamshell, `height` high, centred on the origin, the front facing +z. */
export function makeClamshell(image: HTMLImageElement, title: string, height: number, envMap: THREE.Texture | null): KeepCase {
  const width = height * CLAMSHELL_ASPECT
  const depth = height * DEPTH
  const H = 1024
  const edgeW = Math.max(96, H * DEPTH)
  const textures: THREE.Texture[] = []
  const lit = (canvas: HTMLCanvasElement, roughness: number): THREE.MeshStandardMaterial => {
    const map = texture(canvas)
    textures.push(map)
    return new THREE.MeshStandardMaterial({ map, roughness, metalness: 0, envMap, envMapIntensity: 0.5 })
  }
  const frontMap = texture(paintFront(image, H * CLAMSHELL_ASPECT, H))
  textures.push(frontMap)
  const [back, bctx] = sheet(H * CLAMSHELL_ASPECT, H)
  paintBack(bctx, image, title, 0, back.width, H)
  const plastic = new THREE.MeshStandardMaterial({ color: 0x141415, roughness: 0.38, metalness: 0, envMap, envMapIntensity: 0.5 })
  // BoxGeometry's faces: +x (the open edge), −x (the spine), +y, −y, +z (front), −z (back).
  const materials: THREE.Material[] = [
    lit(paintOpenEdge(edgeW, H), 0.4),
    lit(paintSpine(title, edgeW, H), 0.4),
    plastic,
    plastic,
    new THREE.MeshBasicMaterial({ map: frontMap }),
    lit(back, 0.6)
  ]
  // The open edge's canvas runs front to back left to right: its face's u runs from +z to −z, as wanted.
  const object = new THREE.Group()
  object.add(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials))
  return { object, materials: [...new Set(materials)], textures, width, height }
}
