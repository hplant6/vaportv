import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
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

/** A real case is about 133 × 190 mm; deep as two DVD cases and then some (Henry: "much thicker"). */
export const CLAMSHELL_ASPECT = 133 / 190
const DEPTH = 34 / 190
/** The back half's share of the depth; the front lid is the rest. */
const BACK = 0.5
/** How far the back half stands out past the lid on the open edge, the top and the bottom (the lip), of the height. */
const LIP = 3 / 190
/** Turned a little further than the other cases, so its open edge and the lip show. */
export const CLAMSHELL_YAW = -0.42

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

/** The cover cropped to the lid's shape, centred, a faint sheen of the clear sleeve over it. */
function paintFront(image: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const dw = image.naturalWidth * scale
  const dh = image.naturalHeight * scale
  ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh)
  const g = ctx.createLinearGradient(0, 0, w * 0.6, h * 0.6)
  g.addColorStop(0, 'rgba(255,255,255,0.08)')
  g.addColorStop(0.5, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  return canvas
}

/** An edge of black plastic: a catch of light along its front corner (the left of the canvas). */
function paintEdge(w: number, h: number, colour: string, light = 0.16): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  const g = ctx.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, colour)
  g.addColorStop(1, colour)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = `rgba(255,255,255,${light})`
  ctx.fillRect(0, 0, 3, h)
  ctx.fillStyle = 'rgba(0,0,0,0.5)'
  ctx.fillRect(w - 3, 0, 3, h)
  return canvas
}

/**
 * A Genesis game's clamshell, `height` high, centred on the origin, the front facing +z: the back half full size,
 * the front lid on it a lip smaller on the open edge, top and bottom (flush at the hinge), the cover on the lid.
 */
export function makeClamshell(image: HTMLImageElement, title: string, height: number, envMap: THREE.Texture | null): KeepCase {
  const width = height * CLAMSHELL_ASPECT
  const depth = height * DEPTH
  const lip = height * LIP
  const backD = depth * BACK
  const lidD = depth - backD
  const lidW = width - lip
  const lidH = height - lip * 2
  const H = 1024
  const textures: THREE.Texture[] = []
  const map = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const t = texture(canvas)
    textures.push(t)
    return t
  }
  const standard = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0, envMap, envMapIntensity: 0.5, ...o })
  const black = standard({ color: 0x141415 })
  const grey = standard({ color: 0x3c3c3f, roughness: 0.45 })
  const edgePx = Math.max(64, (H * lidD) / height)
  const lidEdge = standard({ map: map(paintEdge(edgePx, H, '#151516')) })
  const backEdge = standard({ map: map(paintEdge(edgePx, H, '#3e3e41', 0.1)), roughness: 0.45 })
  const [back, bctx] = sheet(H * CLAMSHELL_ASPECT, H)
  paintBack(bctx, image, title, 0, back.width, H)
  const front = new THREE.MeshBasicMaterial({ map: map(paintFront(image, (H * lidW) / height, (H * lidH) / height)) })
  const backFace = standard({ map: map(back), roughness: 0.6 })

  const object = new THREE.Group()
  // BoxGeometry's faces: +x (the open edge), −x (the hinge), +y, −y, +z (front), −z (back).
  // The inner (back) case's corners rounded more than the lid's (Henry).
  const backHalf = new THREE.Mesh(new RoundedBoxGeometry(width, height, backD, 4, lip * 1.6), [backEdge, black, grey, grey, grey, backFace])
  backHalf.position.z = -depth / 2 + backD / 2
  const lid = new THREE.Mesh(new THREE.BoxGeometry(lidW, lidH, lidD), [lidEdge, black, black, black, front, black])
  lid.position.set(-lip / 2, 0, depth / 2 - lidD / 2)
  // The latch: a small black tab on the open edge, across the seam, at the middle.
  const latch = new THREE.Mesh(new THREE.BoxGeometry(lip * 1.2, height * 0.07, depth * 0.36), black)
  latch.position.set(width / 2 - lip * 0.4, 0, -depth / 2 + backD)
  object.add(backHalf, lid, latch)
  const materials = [black, grey, lidEdge, backEdge, front, backFace]
  return { object, materials, textures, width, height }
}
