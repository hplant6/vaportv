import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { paintBack, type KeepCase } from './keepCase'

// The Genesis / Mega Drive's plastic clamshell (Henry 2026-12-11, from photos of an empty one; no holes, slots or
// hang tab): square-cornered black plastic, flat front, the cover printed edge to edge under the clear outer
// sleeve. The open right edge (the one that's seen): the front half black, the seam, the back half a lighter
// grey a little inset, a small latch at the middle. The left edge is the spine: black, the title down it.

/** The systems in this case (Henry 2026-12-12: Sega's own, Neo Geo, Atari 2600/5200; Jaguar and 7800 are cardboard,
 *  and the Game Gear's small square cardboard boxes). */
const SYSTEMS = new Set(['genesis', 'megadrive', 'megadrivejp', 'sega32x', 'mastersystem', 'neogeo', 'atari2600', 'atari5200'])

export function isClamshell(platform: string): boolean {
  return SYSTEMS.has(platform)
}

/** A real case is about 133 × 190 mm; its depth by eye (Henry). Everything below in mm, scaled to the height. */
const W_MM = 133
const H_MM = 190
export const CLAMSHELL_ASPECT = W_MM / H_MM
/** The cover: a thin shell, front and back and round the hinge (the spine), the inner halves sandwiched in it. */
const SHELL_MM = 7
/** How far the cover stands out past the inner halves on the open edge, top and bottom. */
const LIP_MM = 1.2
/** The inner halves' corner radius, and the seam between them. */
const INNER_RADIUS_MM = 7
const SEAM_MM = 0.8
/** Each inner half's thickness (Henry: 40% less than the 35 mm first tried, then 10% less); the case's depth follows. */
const INNER_MM = 18.9
/** The inner halves' face, as a share of the space inside the covers' lip (Henry: 1.5% smaller; 5% was too much). */
const INNER_SCALE = 0.985
const DEPTH_MM = SHELL_MM * 2 + SEAM_MM + INNER_MM * 2
/** Turned a little further than the other cases, so its open edge shows. */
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

/** The cover cropped to the lid's shape, centred (the clear sleeve's gloss is its own pane over it now). */
function paintFront(image: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = sheet(w, h)
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const dw = image.naturalWidth * scale
  const dh = image.naturalHeight * scale
  ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh)
  return canvas
}

/**
 * A Genesis game's clamshell, `height` high, centred on the origin, the front facing +z (Henry's sketch): a thin
 * front cover with the art, two rounded inner halves (the seam between them where the case opens), a thin back
 * cover; the covers joined round the hinge by the spine, and standing a lip proud of the halves elsewhere. Over the
 * front, the clear outer sleeve: a glossy pane (Henry 2026-12-12, as the DVD case's). `image` null: a blank case (a game
 * with no cover): the black plastic under the sleeve, nothing printed.
 */
export function makeClamshell(image: HTMLImageElement | null, title: string, height: number, envMap: THREE.Texture | null): KeepCase {
  const mm = height / H_MM
  const width = W_MM * mm
  const depth = DEPTH_MM * mm
  const shell = SHELL_MM * mm
  const lip = LIP_MM * mm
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
  // One dark plastic throughout (Henry).
  const inner = black
  const seam = new THREE.MeshBasicMaterial({ color: 0x050505 })
  let front: THREE.Material = black
  let backFace: THREE.Material = black
  if (image) {
    const [back, bctx] = sheet(H * CLAMSHELL_ASPECT, H)
    paintBack(bctx, image, title, 0, back.width, H)
    front = new THREE.MeshBasicMaterial({ map: map(paintFront(image, H * CLAMSHELL_ASPECT, H)) })
    backFace = standard({ map: map(back), roughness: 0.6 })
  }

  const object = new THREE.Group()
  // BoxGeometry's faces: +x (the open edge), −x (the hinge), +y, −y, +z (front), −z (back).
  const plate = (faces: THREE.Material[], z: number): void => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(width, height, shell, 2, shell * 0.3), faces)
    m.position.z = z
    object.add(m)
  }
  plate([black, black, black, black, front, black], depth / 2 - shell / 2)
  plate([black, black, black, black, black, backFace], -depth / 2 + shell / 2)
  // The spine: the cover round the hinge side, between the plates.
  const spine = new THREE.Mesh(new THREE.BoxGeometry(shell, height, depth - shell * 2), black)
  spine.position.x = -width / 2 + shell / 2
  object.add(spine)
  // The two inner halves: a lip in from the covers on the open edge, top and bottom; the seam between them.
  const innerW = (width - shell - lip) * INNER_SCALE
  const innerH = (height - lip * 2) * INNER_SCALE
  const halfD = INNER_MM * mm
  const radius = Math.min(INNER_RADIUS_MM * mm, halfD / 2)
  const innerX = -width / 2 + shell + innerW / 2
  for (const z of [SEAM_MM * mm / 2 + halfD / 2, -(SEAM_MM * mm / 2 + halfD / 2)]) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(innerW, innerH, halfD, 4, radius), inner)
    m.position.set(innerX, 0, z)
    object.add(m)
  }
  // Dark in the seam (no gap to see through).
  const core = new THREE.Mesh(new THREE.BoxGeometry(innerW - radius * 2, innerH - radius * 2, SEAM_MM * mm * 1.5), seam)
  core.position.x = innerX
  object.add(core)
  // The clear sleeve over the front: a glossy pane a hair proud of it, catching the room's light.
  // A soft diagonal glare across it (the light caught in the plastic), over the room's reflection.
  const [glare, gctx] = sheet(256, 256 / CLAMSHELL_ASPECT)
  const g = gctx.createLinearGradient(0, 0, glare.width, glare.height)
  g.addColorStop(0, 'rgba(255,255,255,0.26)')
  g.addColorStop(0.26, 'rgba(255,255,255,0.08)')
  g.addColorStop(0.34, 'rgba(255,255,255,0.32)')
  g.addColorStop(0.44, 'rgba(255,255,255,0.05)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  gctx.fillStyle = g
  gctx.fillRect(0, 0, glare.width, glare.height)
  // The plastic's reflection of the room (lit), and the glare added over it unlit (lit, it came out a dim grey).
  const sleeve = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, envMap, envMapIntensity: 2.2 })
  // Half as much over a blank case's black, which it otherwise washed to grey.
  const shine = new THREE.MeshBasicMaterial({ map: map(glare), transparent: true, opacity: image ? 1 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending })
  const paneGeometry = new THREE.PlaneGeometry(width, height)
  for (const [material, order, lift] of [[sleeve, 2, 0.3], [shine, 3, 0.35]] as const) {
    const pane = new THREE.Mesh(paneGeometry, material)
    pane.position.z = depth / 2 + mm * lift
    pane.renderOrder = order
    object.add(pane)
  }
  return { object, materials: [...new Set([black, seam, front, backFace, sleeve, shine])], textures, width, height, front: { x: 0, y: 0, width, height, z: depth / 2 + mm * 0.5, perMm: mm } }
}
