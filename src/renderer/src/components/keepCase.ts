import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The keep case (docs/physical-media-plan.md): the list view's game box for the disc systems and Steam
// (Henry, 2026-12-11), in place of a cover on a black block. One model (private/dvd-case.vtm, split from a
// BlenderKit set of PS5 cases): the plastic shell (Case), the printed insert (Insert) and the clear sleeve over
// it (Film, left out: it clipped in and out of the cover art, Henry 2026-12-11). Each system recolours the shell and sizes it to its real case; the insert is painted here, as a
// real one is printed: back | spine | front, left to right, on one sheet. Without the model (anyone else's
// build) BoxStage keeps its plain block.
// The CD systems' jewel case (Henry 2026-12-11, private/jewel-case.vtm, from his cd.blend, no disc): the clear
// lid and base (Case), the tray (Tray), the booklet (Cover) and the back insert (Inlay), printed spine | back |
// spine as a real one is, its ends folded up either side.
// Films and shows: a VHS tape in its cardboard sleeve (Henry 2026-12-11, private/vhs-case.vtm, one tape split from
// his apps.blend): the sleeve (Sleeve), printed back | spine | front | inside, open down its right edge, where the
// cassette (Tape) shows, slid partway out (TAPE_OUT; Henry: so it reads as a tape). Only the front and that right
// edge are seen.

/** A system's case: its plastic, and its real size in mm (height, width, depth). */
interface CaseLook {
  /** Which model: the keep case (DVD-style) or the CD jewel case. */
  model: CaseModel
  /** A jewel case's tray: its colour, or clear plastic (Henry 2026-12-13: PlayStation's, Dreamcast's). */
  tray?: number | 'clear'
  /** A jewel case's spine bar (the tray's ribbed strip down the left of the front): its plastic, black unless said. */
  hinge?: number
  /**
   * A jewel case whose spine bar is clear, a print behind it (Henry 2026-12-13: PlayStation's, Dreamcast's): the prints'
   * names (private/jewel-spines/<name>.webp). Two: the first (a white band) for a cover light down its left edge, else the second.
   */
  prints?: string[]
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

export type CaseModel = 'keep' | 'jewel' | 'vhs'

const DVD: [number, number, number] = [190, 135, 14]
/** A CD jewel case: 125 high, 142 wide (with the hinge), 10 deep. */
const JEWEL: [number, number, number] = [125, 142, 10]
/**
 * Saturn's long box (Henry 2026-12-13; the Sega CD's games, their covers square, in the standard case): the same case, about twice as tall and twice as thick, as wide.
 * 220 high from his straight-on photo of an empty one (1.55 times its width); a game's own as tall as its cover needs
 * (jewelSize). Its games from Japan and Europe came in the standard case: a cover about square gets that.
 */
const LONG_JEWEL: [number, number, number] = [220, 142, 20]

/** A case's size for this cover: a long box's as tall as the cover's shape asks (its booklet 122 wide), or the standard case's for a square one. */
function jewelSize(look: CaseLook, image: HTMLImageElement | null): [number, number, number] {
  if (look.model !== 'jewel' || look.size === JEWEL || !image) return look.size
  const aspect = image.naturalWidth / image.naturalHeight
  if (aspect >= 0.8) return JEWEL
  const booklet = 122 / aspect
  return [Math.min(240, Math.max(160, JEWEL[0] + booklet - 119)), look.size[1], look.size[2]]
}
/** A VHS sleeve, as the model's proportions (a real one is about 194 × 107 × 26). */
const VHS: [number, number, number] = [194, 107, 26.5]
const BLU_RAY: [number, number, number] = [171, 135, 13]

const BLACK = { model: 'keep' as const, colour: 0x151517, opacity: 1, roughness: 0.32 }
const BLUE = { model: 'keep' as const, colour: 0x1f56d6, opacity: 0.86, roughness: 0.2 }
const GREEN = { model: 'keep' as const, colour: 0x2a9a3c, opacity: 0.86, roughness: 0.2 }
const RED = { model: 'keep' as const, colour: 0xd0222a, opacity: 0.88, roughness: 0.2 }
const WHITE = { model: 'keep' as const, colour: 0xececee, opacity: 1, roughness: 0.3 }
const CLEAR = { model: 'keep' as const, colour: 0xdde4ee, opacity: 0.5, roughness: 0.12 }
const CERULEAN = { model: 'keep' as const, colour: 0x2f9be6, opacity: 0.88, roughness: 0.2 }

/** The jewel case: clear lid and base, the tray's colour per system. */
const JEWEL_CLEAR = { model: 'jewel' as const, colour: 0xe4eaf2, opacity: 0.22, roughness: 0.05, size: JEWEL }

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
  // CD systems: jewel cases, black trays (the plan's table).
  psx: { ...JEWEL_CLEAR, tray: 'clear', prints: ['ps1-spine', 'ps1-spine'], band: '#0d0d0f', bandText: '#ffffff', label: 'PlayStation', ...dark },
  saturn: { ...JEWEL_CLEAR, size: LONG_JEWEL, tray: 0x141416, band: '#0d0d0f', bandText: '#e8e8e8', label: 'SEGA SATURN', ...dark },
  segacd: { ...JEWEL_CLEAR, tray: 0x141416, band: '#0d0d0f', bandText: '#e8e8e8', label: 'SEGA CD', ...dark },
  dreamcast: { ...JEWEL_CLEAR, tray: 'clear', prints: ['dreamcast-white', 'dreamcast-black'], band: '#f4f4f4', bandText: '#f26b1d', label: 'Dreamcast', ...light },
  tgcd: { ...JEWEL_CLEAR, tray: 0x141416, band: '#0d0d0f', bandText: '#ff8a1c', label: 'TurboGrafx-CD', ...dark },
  // Henry's coming systems, on the standard case: the Neo Geo CD's, and the PC-FX's with its white spine bar.
  neogeocd: { ...JEWEL_CLEAR, tray: 0x141416, band: '#0d0d0f', bandText: '#e8e8e8', label: 'NEO GEO CD', ...dark },
  pcfx: { ...JEWEL_CLEAR, tray: 0x141416, hinge: 0xc9c9cc, band: '#f4f4f4', bandText: '#202024', label: 'PC-FX', ...light },
  // Films and shows (Video): a VHS tape in its sleeve; the cassette black.
  media: { model: 'vhs', colour: 0x161618, opacity: 1, roughness: 0.42, size: VHS, band: '#0d0d0f', bandText: '#e8e8e8', label: 'VHS', ...dark },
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

type PartName = 'Case' | 'Insert' | 'Film' | 'Tray' | 'Hinge' | 'Cover' | 'Inlay' | 'Sleeve' | 'Tape'

interface Template {
  model: CaseModel
  /** Each part, as a unit cube (−0.5…0.5 on every axis), the front facing +z and the spine at −x. */
  parts: { name: PartName; geometry: THREE.BufferGeometry }[]
}

const MODELS: Record<CaseModel, { url: string; parts: PartName[]; needs: PartName }> = {
  // Film: the clear sleeve, on a blank case only (over a cover it clipped in and out of the art).
  keep: { url: 'private/dvd-case.vtm', parts: ['Case', 'Insert', 'Film'], needs: 'Insert' },
  jewel: { url: 'private/jewel-case.vtm', parts: ['Case', 'Tray', 'Cover', 'Inlay'], needs: 'Cover' },
  vhs: { url: 'private/vhs-case.vtm', parts: ['Sleeve', 'Tape'], needs: 'Sleeve' }
}

/**
 * A copy with every attribute in plain floats. The optimiser packs them into normalised 16-bit integers
 * (−1…1, the scale kept on the node): transformed in place, a model bigger than a unit across (the VHS tape)
 * overflowed and came out torn.
 */
function unpacked(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = source.clone()
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const a = attr as THREE.BufferAttribute
    if (a.array instanceof Float32Array && !a.normalized) continue
    const out = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c)
    geometry.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize))
  }
  return geometry
}

/** The jewel case's spine bar, in the unit cube: its right edge, and its front face's (Henry's prints fill that face). */
const HINGE_LEFT = -0.499
const HINGE_RIGHT = -0.41
const HINGE_TOP = 0.49
/** Just behind the bar's front (0.5), in front of its inner face (0.453): the print, seen through the clear bar. */
const HINGE_PRINT_Z = 0.485

/** `geometry`'s triangles in two: those `pick` doesn't take (by their corners' x), and those it does. */
function splitTriangles(geometry: THREE.BufferGeometry, pick: (xs: number[]) => boolean): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const keep: number[] = []
  const taken: number[] = []
  const position = flat.attributes.position
  for (let i = 0; i < position.count; i += 3) (pick([position.getX(i), position.getX(i + 1), position.getX(i + 2)]) ? taken : keep).push(i)
  const build = (starts: number[]): THREE.BufferGeometry => {
    const out = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(flat.attributes)) {
      const a = attr as THREE.BufferAttribute
      const array = new Float32Array(starts.length * 3 * a.itemSize)
      starts.forEach((start, t) => {
        for (let k = 0; k < 3; k++) for (let c = 0; c < a.itemSize; c++) array[(t * 3 + k) * a.itemSize + c] = a.getComponent(start + k, c)
      })
      out.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize))
    }
    return out
  }
  return [build(keep), build(taken)]
}

/**
 * A taller, thicker jewel case from the standard one (Henry: the long box is the same case, bigger), as maps from the
 * standard case's unit cube to the long one's. Not stretched whole: the case's detail (corners, hinge knuckles, rims) is
 * in its top and bottom tenths, so the height goes into the plain runs between them (`tall`); the depth into a band of the
 * base's walls with next to nothing in it (`deep`).
 */
function longJewel(size: [number, number, number]): { tall: (y: number) => number; deep: (z: number) => number; extraH: number } {
  const [baseH, , baseD] = JEWEL
  const [h, , d] = size
  const extraH = (h - baseH) / baseH / 2
  const extraD = (d - baseD) / baseD
  // Height: the middle to 0.15 kept, the runs from 0.15 to 0.42 out taking the extra, the ends moved by all of it.
  const HUB = 0.15
  const RUN = 0.42
  const tall = (y: number): number => {
    const a = Math.abs(y)
    const out = a <= HUB ? a : a <= RUN ? HUB + (a - HUB) * (1 + extraH / (RUN - HUB)) : a + extraH
    return (Math.sign(y) * out) / (1 + extraH * 2)
  }
  // Depth: the band from −0.32 to −0.2 (the base's walls) taking the extra; the front half and the base's back moved.
  const BAND_BACK = -0.32
  const BAND_FRONT = -0.2
  const deep = (z: number): number =>
    (z >= BAND_FRONT ? z + extraD / 2 : z <= BAND_BACK ? z - extraD / 2 : BAND_BACK - extraD / 2 + (z - BAND_BACK) * (1 + extraD / (BAND_FRONT - BAND_BACK))) / (1 + extraD)
  return { tall, deep, extraH }
}

/**
 * A part of the long box. The tray keeps its height (Henry: its disc well stays a CD's, round; flat plates fill the rest,
 * longTrayPlates); the booklet, back insert and spine bar, flat, stretch evenly (their art not bent); the case as `tall`.
 */
function stretchJewel(geometry: THREE.BufferGeometry, part: PartName, size: [number, number, number]): THREE.BufferGeometry {
  const { tall, deep, extraH } = longJewel(size)
  const out = geometry.clone()
  const position = out.attributes.position as THREE.BufferAttribute
  out.computeBoundingBox()
  const top = Math.max(Math.abs(out.boundingBox!.min.y), Math.abs(out.boundingBox!.max.y))
  const sheetScale = tall(top) / top
  const flat = part === 'Cover' || part === 'Inlay' || part === 'Hinge'
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    position.setY(i, part === 'Tray' ? y / (1 + extraH * 2) : flat ? y * sheetScale : tall(y))
    position.setZ(i, deep(position.getZ(i)))
  }
  out.computeVertexNormals()
  out.computeBoundingBox()
  return out
}

/** The standard tray's ends, its top face's depth and its back's, and its sides (past the spine bar), in its unit cube. */
const TRAY_END = 0.49
const TRAY_TOP = 0.15
const TRAY_BACK = -0.46
const TRAY_LEFT = -0.41
const TRAY_RIGHT = 0.484

/** A long box's tray past the standard one's ends: a flat plate above and below, level with its top, out to the case's ends. */
function longTrayPlates(size: [number, number, number]): THREE.BufferGeometry[] {
  const { tall, deep, extraH } = longJewel(size)
  const inner = (TRAY_END - 0.004) / (1 + extraH * 2)
  const outer = tall(TRAY_END)
  const back = deep(TRAY_BACK)
  const front = deep(TRAY_TOP)
  return [1, -1].map((sign) =>
    new THREE.BoxGeometry(TRAY_RIGHT - TRAY_LEFT, outer - inner, front - back).translate((TRAY_LEFT + TRAY_RIGHT) / 2, (sign * (inner + outer)) / 2, (front + back) / 2)
  )
}

const prints = new Map<string, Promise<HTMLImageElement | null>>()
function loadPrint(name: string): Promise<HTMLImageElement | null> {
  let print = prints.get(name)
  if (!print) {
    const image = new Image()
    image.src = new URL(`private/jewel-spines/${name}.webp`, document.baseURI).href
    print = image.decode().then(
      () => image,
      () => null
    )
    prints.set(name, print)
  }
  return print
}

/**
 * The print behind a clear spine bar for `look`'s case with this cover (null: none, or this build hasn't Henry's prints).
 * Two to choose from (Dreamcast's): the white one where the cover's left edge is light, as its own band is.
 */
export async function spinePrintFor(look: CaseLook | undefined, cover: HTMLImageElement | null): Promise<HTMLImageElement | null> {
  if (!look?.prints || !cover) return null
  const [light, dark] = look.prints
  if (light === dark) return loadPrint(light)
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 32
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  // Its left 6%, top to bottom, squeezed to a few pixels: a band is light and even down its length (art to the edge, as
  // Europe's covers are, isn't, however bright).
  ctx.drawImage(cover, 0, 0, cover.naturalWidth * 0.06, cover.naturalHeight, 0, 0, 4, 32)
  const data = ctx.getImageData(0, 0, 4, 32).data
  const lum: number[] = []
  for (let i = 0; i < data.length; i += 4) lum.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])
  const mean = lum.reduce((a, b) => a + b, 0) / lum.length
  const spread = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length)
  return loadPrint(mean > 170 && spread < 35 ? light : dark)
}

const templates = new Map<CaseModel, Promise<Template | null>>()

/** A case model, loaded once (null if it isn't in this build). */
export function loadKeepCase(model: CaseModel = 'keep'): Promise<Template | null> {
  const spec = MODELS[model]
  if (!templates.has(model)) templates.set(model, (async () => {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await loadModel(spec.url), '')
    gltf.scene.updateMatrixWorld(true)
    // Blender's front (+X) is glTF's +X: turned a quarter so it faces +z, the spine to the left.
    const turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
    const parts: Template['parts'] = []
    const bounds = new THREE.Box3()
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // Blender's numbered duplicates (Case.001) are the part all the same.
      const name = (mesh.material as THREE.Material).name.replace(/\.\d+$/, '') as PartName
      if (!spec.parts.includes(name)) return
      const geometry = unpacked(mesh.geometry).applyMatrix4(mesh.matrixWorld).applyMatrix4(turn)
      geometry.computeBoundingBox()
      // The case's size is its shell and insert's, as before the film came back: it lies over them.
      if (name !== 'Film') bounds.union(geometry.boundingBox!)
      parts.push({ name, geometry })
    })
    if (!parts.some((p) => p.name === spec.needs)) return null
    // To a unit cube round the origin, so each system scales it to its own size.
    const centre = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    for (const p of parts) p.geometry.translate(-centre.x, -centre.y, -centre.z).scale(1 / size.x, 1 / size.y, 1 / size.z)
    if (model === 'jewel') {
      // The tray's spine bar (its ribbed strip down the front's left edge) a part of its own, for its own plastic.
      const tray = parts.find((p) => p.name === 'Tray')
      if (tray) {
        const [rest, bar] = splitTriangles(tray.geometry, (xs) => Math.max(...xs) < HINGE_RIGHT + 0.005)
        tray.geometry = rest
        parts.push({ name: 'Hinge', geometry: bar })
      }
    }
    return { model, parts }
  })().catch((err) => {
    console.warn(`case model ${model}:`, err)
    return null
  }))
  return templates.get(model)!
}

/** Fits `text` on one line no wider than `width`, shrinking from `size`. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, size: number, font: string): number {
  let s = size
  ctx.font = `${s}px ${font}`
  while (s > 10 && ctx.measureText(text).width > width) ctx.font = `${(s -= 2)}px ${font}`
  return s
}

const fonts = (): { display: string; body: string } => {
  const css = getComputedStyle(document.documentElement)
  return { display: css.getPropertyValue('--font-display').trim() || 'sans-serif', body: css.getPropertyValue('--font-body').trim() || 'sans-serif' }
}

/** A back: the cover again, dark and soft, with the title over it (no back covers are scraped yet). */
export function paintBack(ctx: CanvasRenderingContext2D, image: HTMLImageElement, title: string, x: number, w: number, h: number): void {
  const { display } = fonts()
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, 0, w, h)
  ctx.clip()
  ctx.filter = 'blur(28px) brightness(0.42) saturate(1.2)'
  ctx.drawImage(image, x - 60, -60, w + 120, h + 120)
  ctx.filter = 'none'
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  const size = fit(ctx, title, w - 120, 52, display)
  ctx.font = `${size}px ${display}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(title, x + 60, 70)
  ctx.restore()
}

/** A spine: the system's band at the top, the title down the rest, read from the top (as a shelf of them reads). */
function paintSpine(ctx: CanvasRenderingContext2D, look: CaseLook, title: string, x: number, w: number, h: number): void {
  const { display, body } = fonts()
  ctx.fillStyle = look.spine
  ctx.fillRect(x, 0, w, h)
  const bandH = Math.round(h * 0.15)
  ctx.fillStyle = look.band
  ctx.fillRect(x, 0, w, bandH)
  ctx.save()
  ctx.translate(x + w / 2, 0)
  ctx.rotate(Math.PI / 2)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = look.bandText
  const labelSize = fit(ctx, look.label, bandH - 24, Math.round(w * 0.5), display)
  ctx.font = `${labelSize}px ${display}`
  ctx.fillText(look.label, bandH / 2, 0)
  ctx.fillStyle = look.spineText
  const titleSize = fit(ctx, title, h - bandH - 60, Math.round(w * 0.46), body)
  ctx.font = `600 ${titleSize}px ${body}`
  ctx.textAlign = 'left'
  ctx.fillText(title, bandH + 30, 0)
  ctx.restore()
}

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return [canvas, canvas.getContext('2d')!]
}

/** The keep case's sheet for a game: back | spine | front, the front its cover to the edges (covers are made for their case's shape). */
function paintInsert(image: HTMLImageElement, look: CaseLook, title: string): HTMLCanvasElement {
  const [canvas, ctx] = sheet(SHEET_H * SHEET_ASPECT, SHEET_H)
  const { width: w, height: h } = canvas
  const backW = Math.round(w * BACK_END)
  const spineW = Math.round(w * SPINE_END) - backW
  ctx.drawImage(image, backW + spineW, 0, w - backW - spineW, h)
  paintBack(ctx, image, title, 0, backW, h)
  paintSpine(ctx, look, title, backW, spineW, h)
  return canvas
}

/** The jewel case's booklet: 122 × 119 mm; the cover filling it, cropped (not stretched) where it's another shape. */
const COVER_ASPECT = 122 / 119
function paintCover(image: HTMLImageElement, aspect = COVER_ASPECT): HTMLCanvasElement {
  const [canvas, ctx] = sheet(SHEET_H * aspect, SHEET_H)
  const { width: w, height: h } = canvas
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const iw = image.naturalWidth * scale
  const ih = image.naturalHeight * scale
  ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih)
  return canvas
}

/** The jewel case's back insert, as its UVs lay it out: spine | back | spine (each spine this share of the width). */
const INLAY_SPINE = 0.0512
const INLAY_ASPECT = 154 / 120
function paintInlay(image: HTMLImageElement, look: CaseLook, title: string, aspect = INLAY_ASPECT): HTMLCanvasElement {
  const [canvas, ctx] = sheet(SHEET_H * aspect, SHEET_H)
  const { width: w, height: h } = canvas
  const spineW = Math.round(w * INLAY_SPINE)
  paintBack(ctx, image, title, spineW, w - spineW * 2, h)
  paintSpine(ctx, look, title, 0, spineW, h)
  paintSpine(ctx, look, title, w - spineW, spineW, h)
  return canvas
}

/** The VHS sleeve, as its UVs lay it out: back | spine | front | inside (these shares of the width); its height runs down the tape. */
const SLEEVE_SPINE = 0.4337
const SLEEVE_FRONT = 0.5415
const SLEEVE_INSIDE = 0.9752
const SLEEVE_ASPECT = 24.17 / 19.08
/** How far the tape is slid out of the sleeve's open right side, as a share of the sleeve's width. */
const TAPE_OUT = 0.16
function paintSleeve(image: HTMLImageElement, look: CaseLook, title: string): HTMLCanvasElement {
  const [canvas, ctx] = sheet(SHEET_H * SLEEVE_ASPECT, SHEET_H)
  const { width: w, height: h } = canvas
  const spineX = Math.round(w * SLEEVE_SPINE)
  const frontX = Math.round(w * SLEEVE_FRONT)
  const insideX = Math.round(w * SLEEVE_INSIDE)
  // The front: the poster filling it, cropped (not stretched).
  const fw = insideX - frontX
  const scale = Math.max(fw / image.naturalWidth, h / image.naturalHeight)
  const iw = image.naturalWidth * scale
  const ih = image.naturalHeight * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(frontX, 0, fw, h)
  ctx.clip()
  ctx.drawImage(image, frontX + (fw - iw) / 2, (h - ih) / 2, iw, ih)
  ctx.restore()
  paintBack(ctx, image, title, 0, spineX, h)
  paintSpine(ctx, look, title, spineX, frontX - spineX, h)
  // The inside, the ends and the open edge: plain grey card.
  ctx.fillStyle = '#2b2825'
  ctx.fillRect(insideX, 0, w - insideX, h)
  return canvas
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  // glTF's UVs start at the top, as the canvas does: not flipped.
  t.flipY = false
  return t
}

export interface KeepCase {
  /** The case, centred on the origin, front facing +z. */
  object: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  width: number
  height: number
  /** Where its front is, for stickers (a blank case's: stickers.ts). */
  front?: CaseFront
}

/** A case's front, in its object's space: its middle, its size, the depth just outside it (on any clear plastic); and its units per mm. */
export interface CaseFront {
  x: number
  y: number
  width: number
  height: number
  z: number
  perMm: number
}

/** A game's case, sized to fit the box's space as the plain boxes are (1 high, or narrower). */
/**
 * `image` null: a blank case (a game with no cover; DVD and jewel cases), nothing printed (Henry 2026-12-12): a DVD case's
 * shell under its clear sleeve; a jewel case's clear lid and base over its tray, empty.
 */
export function makeKeepCase(model: Template, look: CaseLook, image: HTMLImageElement | null, title: string, envMap: THREE.Texture | null, stockSleeve?: HTMLImageElement, spinePrint?: HTMLImageElement | null): KeepCase {
  const size = jewelSize(look, image)
  const [mmH, mmW, mmD] = size
  const aspect = mmW / mmH
  const height = Math.min(1, 0.8 / aspect)
  const width = height * aspect
  const depth = (height * mmD) / mmH
  const translucent = look.opacity < 1
  const shell = new THREE.MeshStandardMaterial({
    color: look.colour,
    roughness: look.roughness,
    metalness: 0,
    transparent: translucent,
    opacity: look.opacity,
    // A clear jewel case's lid mustn't hide what's under it from the depth test.
    depthWrite: !(translucent && model.model === 'jewel'),
    envMap
  })
  const textures: THREE.Texture[] = []
  // The printed parts unlit, so the cover keeps its own colours (as the plain boxes'); both sides, as the
  // inserts are thin sheets seen from either face.
  const printed = (canvas: HTMLCanvasElement): THREE.MeshBasicMaterial => {
    const map = texture(canvas)
    textures.push(map)
    return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
  }
  const materials: Partial<Record<PartName, THREE.Material>> = { Case: shell }
  if (!image && model.model === 'keep') {
    // Nothing printed: the insert's place is the case's own plastic inside, solid (else it's see-through: Henry), lit
    // as the shell is; the clear sleeve over it.
    materials.Insert = new THREE.MeshStandardMaterial({ color: look.colour, roughness: Math.max(look.roughness, 0.35), metalness: 0, side: THREE.DoubleSide, envMap })
    materials.Film = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, envMap })
  } else if (model.model === 'jewel') {
    materials.Tray =
      look.tray === 'clear'
        ? new THREE.MeshStandardMaterial({ color: 0xe8edf3, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMap })
        : new THREE.MeshStandardMaterial({ color: look.tray ?? 0x141416, roughness: 0.45, metalness: 0, envMap })
    // The spine bar: its plastic; or, with a print (Henry: the ribs are the print's, inside the case), none: the
    // case's own clear front over the print.
    // A clear-spined case's blank has none either (its print is a game's).
    if (!look.prints) materials.Hinge = new THREE.MeshStandardMaterial({ color: look.hinge ?? (typeof look.tray === 'number' ? look.tray : 0x141416), roughness: 0.45, metalness: 0, envMap })
    if (image) {
      // A long box's sheets are taller by as much as the case (the booklet 122 × 119 in the standard case; the back insert 154 × 120).
      const extra = mmH - JEWEL[0]
      materials.Cover = printed(paintCover(image, COVER_ASPECT * (119 / (119 + extra))))
      materials.Inlay = printed(paintInlay(image, look, title, INLAY_ASPECT * (120 / (120 + extra))))
    }
  } else if (!image && model.model === 'vhs') {
    // A blank tape: a stock sleeve, already in the sleeve's layout (blankSleeve).
    materials.Tape = shell
    if (stockSleeve) {
      const [canvas, ctx] = sheet(SHEET_H * SLEEVE_ASPECT, SHEET_H)
      ctx.drawImage(stockSleeve, 0, 0, canvas.width, canvas.height)
      materials.Sleeve = printed(canvas)
    }
  } else if (!image) {
    // (Nothing else has a blank: BoxStage asks for none.)
  } else if (model.model === 'vhs') {
    materials.Tape = shell
    materials.Sleeve = printed(paintSleeve(image, look, title))
  } else materials.Insert = printed(paintInsert(image, look, title))
  const object = new THREE.Group()
  // Its scale (units per mm), and a sticker's lift off its front.
  const perMm = height / mmH
  const lift = perMm * 0.5
  const long = model.model === 'jewel' && (mmH !== JEWEL[0] || mmD !== JEWEL[2])
  for (const part of model.parts) {
    const material = materials[part.name]
    if (!material) continue
    const mesh = new THREE.Mesh(long ? stretchJewel(part.geometry, part.name, size) : part.geometry.clone(), material)
    mesh.scale.set(width, height, depth)
    // The shell, then what's printed on or under it.
    mesh.renderOrder = part.name === 'Case' ? (model.model === 'jewel' ? 2 : 0) : part.name === 'Tape' ? 0 : part.name === 'Film' ? 2 : 1
    object.add(mesh)
  }
  if (long && materials.Tray) {
    for (const geometry of longTrayPlates(size)) {
      const plate = new THREE.Mesh(geometry, materials.Tray)
      plate.scale.set(width, height, depth)
      plate.renderOrder = 1
      object.add(plate)
    }
  }
  if (model.model === 'jewel' && spinePrint && image) {
    // The print behind the clear spine bar, filling its front (Henry's prints are its shape), read from the front.
    const map = new THREE.Texture(spinePrint)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    map.needsUpdate = true
    textures.push(map)
    const face = new THREE.MeshBasicMaterial({ map })
    // (Kept with the materials, to be disposed of with them: the jewel case has no film of its own.)
    materials.Film = face
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(HINGE_RIGHT - HINGE_LEFT, HINGE_TOP * 2), face)
    plane.position.set(((HINGE_LEFT + HINGE_RIGHT) / 2) * width, 0, HINGE_PRINT_Z * depth)
    plane.scale.set(width, height, 1)
    plane.renderOrder = 1
    object.add(plane)
  }
  if (model.model === 'vhs') {
    // The tape slid out to the right; the whole thing moved back by half that, so it stays centred in its space.
    const out = width * TAPE_OUT
    for (const mesh of object.children) mesh.position.x = (mesh as THREE.Mesh).material === shell ? out / 2 : -out / 2
    return { object, materials: Object.values(materials), textures, width: width + out, height, front: { x: -out / 2, y: 0, width, height, z: depth / 2 + lift, perMm } }
  }
  // A jewel case's front: its lid, right of the spine bar.
  const front: CaseFront =
    model.model === 'jewel'
      ? { x: ((HINGE_RIGHT + 0.5) / 2) * width, y: 0, width: (0.5 - HINGE_RIGHT) * width, height, z: depth / 2 + lift, perMm }
      : { x: 0, y: 0, width, height, z: depth / 2 + lift, perMm }
  return { object, materials: Object.values(materials), textures, width, height, front }
}

let blankList: Promise<string[]> | undefined
let blankCount = 0
/** This build has blank tape sleeves (known once the list's in: asked for at start). */
export function hasBlankSleeves(): boolean {
  void listBlanks()
  return blankCount > 0
}
function listBlanks(): Promise<string[]> {
  blankList ??= fetch(new URL('private/vhs-blanks.json', document.baseURI).href)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .catch(() => [] as string[])
    .then((list) => ((blankCount = list.length), list))
  return blankList
}
/**
 * A film with no poster's tape sleeve: one of the stock blank-tape prints on Henry's box (private/vhs-blanks.json; none in
 * anyone else's build), the same one for the same title each time. Null when there are none.
 */
export async function blankSleeve(title: string): Promise<HTMLImageElement | null> {
  const list = await listBlanks()
  if (!list.length) return null
  let hash = 0
  for (const c of title) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  const img = new Image()
  img.src = new URL(`private/${list[hash % list.length]}`, document.baseURI).href
  return img.decode().then(
    () => img,
    () => null
  )
}
