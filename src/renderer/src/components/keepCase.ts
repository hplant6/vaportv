import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The keep case (docs/physical-media-plan.md): the list view's game box for the disc systems and Steam
// (Henry, 2026-12-11), in place of a cover on a black block. One model (private/dvd-case.vtm, split from a
// BlenderKit set of PS5 cases): the plastic shell (Case), the printed insert (Insert) and the clear sleeve over
// it (Film). Each system recolours the shell and sizes it to its real case; the insert is painted here, as a
// real one is printed: back | spine | front, left to right, on one sheet. Without the model (anyone else's
// build) BoxStage keeps its plain block.

/** A system's case: its plastic, and its real size in mm (height, width, depth). */
interface CaseLook {
  colour: number
  /** Below 1: translucent plastic. */
  opacity: number
  roughness: number
  size: [number, number, number]
  /** The band at the top of the spine, and the system's name on it. */
  band: string
  bandText: string
  label: string
  /** The rest of the spine. */
  spine: string
  spineText: string
}

const DVD: [number, number, number] = [190, 135, 14]
const BLU_RAY: [number, number, number] = [171, 135, 13]

const BLACK = { colour: 0x151517, opacity: 1, roughness: 0.32 }
const BLUE = { colour: 0x1f56d6, opacity: 0.86, roughness: 0.2 }
const GREEN = { colour: 0x2a9a3c, opacity: 0.86, roughness: 0.2 }
const RED = { colour: 0xd0222a, opacity: 0.88, roughness: 0.2 }
const WHITE = { colour: 0xececee, opacity: 1, roughness: 0.3 }
const CLEAR = { colour: 0xdde4ee, opacity: 0.5, roughness: 0.12 }
const CERULEAN = { colour: 0x2f9be6, opacity: 0.88, roughness: 0.2 }

const dark = { spine: '#0d0d0f', spineText: '#f2f2f2' }
const light = { spine: '#f4f4f4', spineText: '#202024' }

/** Each system's case (the plan's table: Wikipedia's keep case colours and the case-size references). */
const CASES: Record<string, CaseLook> = {
  ps2: { ...BLACK, size: DVD, band: '#0d0d0f', bandText: '#ffffff', label: 'PlayStation 2', ...dark },
  ps3: { ...CLEAR, size: BLU_RAY, band: '#111114', bandText: '#e8e8e8', label: 'PS3', ...dark },
  ps4: { ...BLUE, size: BLU_RAY, band: '#1f56d6', bandText: '#ffffff', label: 'PS4', ...dark },
  ps5: { ...BLUE, size: BLU_RAY, band: '#f4f4f4', bandText: '#111111', label: 'PS5', ...light },
  xbox: { ...BLACK, size: DVD, band: '#0d0d0f', bandText: '#7bd23a', label: 'XBOX', ...dark },
  xbox360: { ...GREEN, size: DVD, band: '#2a9a3c', bandText: '#ffffff', label: 'XBOX 360', ...light },
  xboxone: { ...GREEN, size: DVD, band: '#2a9a3c', bandText: '#ffffff', label: 'XBOX ONE', ...light },
  gamecube: { ...BLACK, size: DVD, band: '#4b3f8f', bandText: '#ffffff', label: 'GAMECUBE', ...dark },
  wii: { ...WHITE, size: DVD, band: '#f4f4f4', bandText: '#8a8a8e', label: 'Wii', ...light },
  wiiu: { ...CERULEAN, size: DVD, band: '#2f9be6', bandText: '#ffffff', label: 'Wii U', ...light },
  switch: { ...RED, size: [170, 105, 10], band: '#d0222a', bandText: '#ffffff', label: 'SWITCH', ...light },
  nds: { ...WHITE, size: [135, 122, 12], band: '#f4f4f4', bandText: '#202024', label: 'DS', ...light },
  n3ds: { ...WHITE, size: [135, 122, 12], band: '#d0222a', bandText: '#ffffff', label: '3DS', ...light },
  psp: { ...CLEAR, size: [168, 99, 14], band: '#111114', bandText: '#ffffff', label: 'PSP', ...dark },
  psvita: { ...BLUE, size: [135, 105, 12], band: '#1f56d6', bandText: '#ffffff', label: 'PS Vita', ...dark },
  // Henry: Steam's games in a plain black DVD case.
  steam: { ...BLACK, size: DVD, band: '#1b2838', bandText: '#c7d5e0', label: 'STEAM', ...dark }
}

/** Whether `platform`'s games come in a keep case. */
export function keepCaseFor(platform: string): CaseLook | undefined {
  return CASES[platform]
}

/** The insert's sheet, as the model's UVs lay it out: back, spine, front, of these shares of its width. */
const BACK_END = 0.4762
const SPINE_END = 0.5238
/** The sheet's width over its height. */
const SHEET_ASPECT = 1.6718
const SHEET_H = 1024

interface Template {
  /** Each part, as a unit cube (−0.5…0.5 on every axis), the front facing +z and the spine at −x. */
  parts: { name: 'Case' | 'Insert' | 'Film'; geometry: THREE.BufferGeometry }[]
}

let template: Promise<Template | null> | null = null

/** The case model, loaded once (null if it isn't in this build). */
export function loadKeepCase(): Promise<Template | null> {
  template ??= (async () => {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await loadModel('private/dvd-case.vtm'), '')
    gltf.scene.updateMatrixWorld(true)
    // Blender's front (+X) is glTF's +X: turned a quarter so it faces +z, the spine to the left.
    const turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
    const parts: Template['parts'] = []
    const bounds = new THREE.Box3()
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const name = (mesh.material as THREE.Material).name
      if (name !== 'Case' && name !== 'Insert' && name !== 'Film') return
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(turn)
      geometry.computeBoundingBox()
      bounds.union(geometry.boundingBox!)
      parts.push({ name, geometry })
    })
    if (!parts.some((p) => p.name === 'Insert')) return null
    // To a unit cube round the origin, so each system scales it to its own size.
    const centre = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    for (const p of parts) p.geometry.translate(-centre.x, -centre.y, -centre.z).scale(1 / size.x, 1 / size.y, 1 / size.z)
    return { parts }
  })().catch(() => null)
  return template
}

/** Fits `text` on one line no wider than `width`, shrinking from `size`. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, size: number, font: string): number {
  let s = size
  ctx.font = `${s}px ${font}`
  while (s > 10 && ctx.measureText(text).width > width) ctx.font = `${(s -= 2)}px ${font}`
  return s
}

/** The insert's sheet for a game: its cover on the front, a spine with the system and its title, a back from the cover. */
function paintInsert(image: HTMLImageElement, look: CaseLook, title: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const w = Math.round(SHEET_H * SHEET_ASPECT)
  const h = SHEET_H
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const backW = Math.round(w * BACK_END)
  const spineX = backW
  const spineW = Math.round(w * SPINE_END) - backW
  const frontX = spineX + spineW
  const frontW = w - frontX
  const display = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'sans-serif'
  const body = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif'

  // The front: the cover, to the edges (covers are made for their case's shape).
  ctx.drawImage(image, frontX, 0, frontW, h)

  // The back: the cover again, dark and soft, with the title over it (no back covers are scraped yet).
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, backW, h)
  ctx.clip()
  ctx.filter = 'blur(28px) brightness(0.42) saturate(1.2)'
  ctx.drawImage(image, -60, -60, backW + 120, h + 120)
  ctx.filter = 'none'
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  const backSize = fit(ctx, title, backW - 120, 52, display)
  ctx.font = `${backSize}px ${display}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(title, 60, 70)
  ctx.restore()

  // The spine: the system's band at the top, the title down the rest, read from the top (as a shelf of them reads).
  ctx.fillStyle = look.spine
  ctx.fillRect(spineX, 0, spineW, h)
  const bandH = Math.round(h * 0.15)
  ctx.fillStyle = look.band
  ctx.fillRect(spineX, 0, spineW, bandH)
  ctx.save()
  ctx.translate(spineX + spineW / 2, 0)
  ctx.rotate(Math.PI / 2)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = look.bandText
  const labelSize = fit(ctx, look.label, bandH - 24, Math.round(spineW * 0.5), display)
  ctx.font = `${labelSize}px ${display}`
  ctx.fillText(look.label, bandH / 2, 0)
  ctx.fillStyle = look.spineText
  const titleSize = fit(ctx, title, h - bandH - 60, Math.round(spineW * 0.46), body)
  ctx.font = `600 ${titleSize}px ${body}`
  ctx.textAlign = 'left'
  ctx.fillText(title, bandH + 30, 0)
  ctx.restore()
  return canvas
}

export interface KeepCase {
  /** The case, centred on the origin, front facing +z. */
  object: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  width: number
  height: number
}

/** A game's keep case, sized to fit the box's space as the plain boxes are (1 high, or narrower). */
export function makeKeepCase(model: Template, look: CaseLook, image: HTMLImageElement, title: string, envMap: THREE.Texture | null): KeepCase {
  const [mmH, mmW, mmD] = look.size
  const aspect = mmW / mmH
  const height = Math.min(1, 0.8 / aspect)
  const width = height * aspect
  const depth = (height * mmD) / mmH
  const sheet = new THREE.CanvasTexture(paintInsert(image, look, title))
  sheet.colorSpace = THREE.SRGBColorSpace
  sheet.anisotropy = 4
  // glTF's UVs start at the top, as the canvas does: not flipped.
  sheet.flipY = false
  const translucent = look.opacity < 1
  const shell = new THREE.MeshStandardMaterial({
    color: look.colour,
    roughness: look.roughness,
    metalness: 0,
    transparent: translucent,
    opacity: look.opacity,
    envMap
  })
  // The insert unlit, so the cover keeps its own colours (as the plain boxes'); the film's sheen lies over it.
  const insert = new THREE.MeshBasicMaterial({ map: sheet })
  const film = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, envMap })
  const object = new THREE.Group()
  for (const part of model.parts) {
    const material = part.name === 'Case' ? shell : part.name === 'Insert' ? insert : film
    const mesh = new THREE.Mesh(part.geometry.clone(), material)
    mesh.scale.set(width, height, depth)
    // Drawn inside out: the shell, then the insert on it, then the film over both.
    mesh.renderOrder = part.name === 'Case' ? 0 : part.name === 'Insert' ? 1 : 2
    object.add(mesh)
  }
  return { object, materials: [shell, insert, film], textures: [sheet], width, height }
}
