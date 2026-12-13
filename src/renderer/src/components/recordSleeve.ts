import * as THREE from 'three'
import { paintBack, type KeepCase } from './keepCase'

// An album in the list view (Henry 2026-12-11, docs/physical-media-plan.md): an LP in its jacket, built here (no
// model): the jacket a thin square card, the cover on its front and a back from it; the record slid partway out
// of the jacket's open right side (the edge that's seen, as the VHS tape is), black grooves round a label in the
// cover's colour; and the loose clear poly sleeve round the jacket, open on the right, standing well clear of
// the cover (the DVD's sleeve film, lying on its cover, flickered through it).

/** A real jacket is 314 mm square and about 3 mm thick; the record 302 mm across, its label 100 mm. */
const JACKET_DEPTH = 3 / 314
const DISC_DIAMETER = 302 / 314
const DISC_DEPTH = 1.4 / 314
const LABEL_SHARE = 100 / 302
/** How far the record is slid out of the jacket, as a share of the jacket's width. */
export const DISC_OUT = 0.2
/** The poly sleeve: how much bigger than the jacket, its gap off the cover, and whether it's drawn at all. */
const SLEEVE_GROW = 0.02
const SLEEVE_GAP = 0.006
const SLEEVE_ON = true

/** The cover's average colour (for the label and the jacket's edges). */
function averageColour(image: HTMLImageElement): [number, number, number] {
  const c = document.createElement('canvas')
  c.width = c.height = 1
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** The back: the cover again, dark and soft, the title over it (keepCase's). */
function paintJacketBack(image: HTMLImageElement, title: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  paintBack(canvas.getContext('2d')!, image, title, 0, 1024, 1024)
  return canvas
}

/** The record's face: fine grooves with a few gaps between tracks, a soft sheen, the label in the cover's colour. */
function paintDisc([r, g, b]: [number, number, number]): HTMLCanvasElement {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2
  ctx.fillStyle = '#0b0b0c'
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.fill()
  const label = c * LABEL_SHARE
  // Grooves: rings a pixel or two apart, a little lighter or darker; wider dark bands between tracks.
  for (let rad = label + 14; rad < c - 10; rad += 1.6) {
    const gap = Math.sin(rad * 0.031) > 0.985
    ctx.strokeStyle = gap ? 'rgba(0,0,0,0.9)' : `rgba(255,255,255,${0.025 + ((rad * 7.3) % 1) * 0.04})`
    ctx.lineWidth = gap ? 2.4 : 0.8
    ctx.beginPath()
    ctx.arc(c, c, rad, 0, Math.PI * 2)
    ctx.stroke()
  }
  // The sheen across it, as a record catches a light.
  const sheen = ctx.createConicGradient(0.6, c, c)
  sheen.addColorStop(0, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.08, 'rgba(255,255,255,0.1)')
  sheen.addColorStop(0.16, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.58, 'rgba(255,255,255,0.1)')
  sheen.addColorStop(0.66, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.arc(c, c, label, 0, Math.PI * 2, true)
  ctx.fill()
  // The label, and the spindle hole.
  ctx.fillStyle = `rgb(${r},${g},${b})`
  ctx.beginPath()
  ctx.arc(c, c, label, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(c, c, label * 0.82, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#050505'
  ctx.beginPath()
  ctx.arc(c, c, 10, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

/** A blank jacket's record: a white label, as a test pressing's. */
export const WHITE_LABEL: [number, number, number] = [226, 220, 204]

let jackets: Promise<string[]> | null = null
/**
 * An album with no cover (Henry 2026-12-12): a plain black jacket, worn at its edges and creased (his vinyl-1.png, a
 * private asset: private/record-blanks), picked by the title where there are several. Its torn, see-through edges laid
 * on black card. Null where this build hasn't them.
 */
export async function blankJacket(title: string): Promise<HTMLImageElement | null> {
  jackets ??= fetch(new URL('private/record-blanks.json', document.baseURI).href)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .catch(() => [] as string[])
  const list = await jackets
  if (!list.length) return null
  let hash = 0
  for (const c of title) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  const print = new Image()
  print.src = new URL(`private/${list[hash % list.length]}`, document.baseURI).href
  if (!(await print.decode().then(() => true, () => false))) return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0a0a0a'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.drawImage(print, 0, 0, 1024, 1024)
  const out = new Image()
  out.src = canvas.toDataURL('image/jpeg', 0.92)
  return out.decode().then(
    () => out,
    () => null
  )
}

/** An album's record in its jacket, `size` square (the jacket's side), centred on the origin, the front facing +z. */
export function makeRecord(image: HTMLImageElement, title: string, size: number, envMap: THREE.Texture | null, label?: [number, number, number]): KeepCase {
  const textures: THREE.Texture[] = []
  const materials: THREE.Material[] = []
  const keep = <T extends THREE.Material>(m: T): T => (materials.push(m), m)
  const colour = averageColour(image)
  const depth = size * JACKET_DEPTH
  const out = size * DISC_OUT
  const object = new THREE.Group()

  // The jacket: cover on the front, the back behind, its edges card in the cover's colour, darkened.
  const front = new THREE.Texture(image)
  front.colorSpace = THREE.SRGBColorSpace
  front.anisotropy = 4
  front.needsUpdate = true
  const back = canvasTexture(paintJacketBack(image, title))
  textures.push(front, back)
  const edge = keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${colour.map((v) => Math.round(v * 0.55)).join(',')})`), roughness: 0.85, metalness: 0 }))
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(size, size, depth), [
    edge,
    edge,
    edge,
    edge,
    keep(new THREE.MeshBasicMaterial({ map: front })),
    keep(new THREE.MeshBasicMaterial({ map: back }))
  ])
  object.add(jacket)

  // The record, inside the jacket and slid out to the right; standing on its edge, its faces to the front and back.
  const face = canvasTexture(paintDisc(label ?? colour))
  textures.push(face)
  const vinyl = keep(new THREE.MeshStandardMaterial({ map: face, roughness: 0.32, metalness: 0, envMap, envMapIntensity: 0.6 }))
  const rim = keep(new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.4, metalness: 0 }))
  const disc = new THREE.Mesh(new THREE.CylinderGeometry((size * DISC_DIAMETER) / 2, (size * DISC_DIAMETER) / 2, size * DISC_DEPTH, 96), [rim, vinyl, vinyl])
  disc.rotation.x = Math.PI / 2
  disc.position.x = out
  object.add(disc)

  // The poly sleeve: a little bigger than the jacket, clear, open down the right (where the record comes out).
  if (SLEEVE_ON) {
    const grow = size * SLEEVE_GROW
    const sw = size + grow
    const sd = depth + size * SLEEVE_GAP * 2
    const poly = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.07, depthWrite: false, envMap, side: THREE.DoubleSide }))
    const sheet = (w: number, h: number): THREE.Mesh => new THREE.Mesh(new THREE.PlaneGeometry(w, h), poly)
    const frontSheet = sheet(sw, sw)
    frontSheet.position.z = sd / 2
    const backSheet = sheet(sw, sw)
    backSheet.position.z = -sd / 2
    const top = sheet(sw, sd)
    top.rotation.x = Math.PI / 2
    top.position.y = sw / 2
    const bottom = top.clone()
    bottom.position.y = -sw / 2
    const left = sheet(sd, sw)
    left.rotation.y = Math.PI / 2
    left.position.x = -sw / 2
    for (const m of [frontSheet, backSheet, top, bottom, left]) {
      m.renderOrder = 3
      object.add(m)
    }
  }

  // Centred on what's there: the jacket and the record out to its right.
  for (const child of object.children) child.position.x -= out / 2
  // Its front for stickers: the jacket's, on the poly sleeve over it (a real jacket's 314 mm).
  const perMm = size / 314
  const outside = (SLEEVE_ON ? depth / 2 + size * SLEEVE_GAP : depth / 2) + perMm * 0.5
  return { object, materials, textures, width: size + out, height: size, front: { x: -out / 2, y: 0, width: size, height: size, z: outside, perMm } }
}
