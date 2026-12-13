import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { markReleased, useGpuGeneration } from '../background/gpuRecovery'
import { pacer } from '../background/pace'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { blankSleeve, keepCaseFor, loadKeepCase, makeKeepCase, spinePrintFor, type KeepCase } from './keepCase'
import { withStickers } from './stickers'
import { blankJacket, DISC_OUT, makeRecord, WHITE_LABEL } from './recordSleeve'
import { blankBoxAspect, blankPaper, isCardboard, loadCardboardLogo, makeCardboardBox } from './cardboardBox'
import { loadTv, makeTv, tvFor, type TvKind, type TvSet } from './tvSet'
import { marqueeTexture } from './marquee'
import { loadConsole } from '../background/product/scene'
import { PRODUCTS } from '../background/products'
import { CLAMSHELL_ASPECT, CLAMSHELL_YAW, isClamshell, makeClamshell } from './segaClamshell'

// List view's box (docs/list-view-plan.md, step 4): the selected game's box in 3D, floating on the
// right as the boxes do in ES-DE's Alpha theme: the cover on the front of a black board (Henry,
// 2026-12-11: not wrapped round it), seen almost straight on, the camera a little to the side and
// above so the edges just show (facing left, towards the list). The board's shape is the cover's own proportions (an SNES box
// wide, a DVD case tall), its thickness a little more for cartridge cartons than disc cases. It
// floats and sways a touch; a new game's board takes the old one's place at once, without turning
// (Henry: smooth above all, nothing spinning as you move). One canvas, drawn at most 30 times a second (less on battery), and not at all while
// the window's hidden or a game is in front.
// The disc systems and Steam get a real keep case instead of the block (keepCase.ts, Henry 2026-12-11): its plastic
// in the system's colour, the cover printed on an insert under a clear film, a spine with the title.

/** How deep each console's box is, as a share of its height. Anything else: a medium box. */
const DEPTH: Record<string, number> = {
  // Disc cases: DVD-style keep cases and jewel cases.
  ps2: 0.24, ps3: 0.24, ps4: 0.24, xbox: 0.24, xbox360: 0.24, gamecube: 0.24, wii: 0.24, wiiu: 0.24,
  switch: 0.24, psx: 0.24, dreamcast: 0.24, saturn: 0.26, segacd: 0.26, neogeocd: 0.24, pcfx: 0.24, psp: 0.28, psvita: 0.28, nds: 0.3, n3ds: 0.3,
  // Cardboard cartridge boxes, and Sega's plastic clamshells: a little thicker.
  nes: 0.26, snes: 0.4, n64: 0.4, gb: 0.41, gbc: 0.41, gba: 0.36, atari7800: 0.4, jaguar: 0.4, lynx: 0.3, tg16: 0.28,
  genesis: 0.32, mastersystem: 0.32, gamegear: 0.26, sega32x: 0.32, neogeo: 0.4, arcade: 0.36,
  cps: 0.36, model2: 0.36, model3: 0.36, naomi: 0.36, naomi2: 0.36, atomiswave: 0.36,
  // The Video tab's films and shows: a DVD case, as the disc consoles'. Music's albums: a CD's jewel case.
  media: 0.24,
  music: 0.16
}
const DEFAULT_DEPTH = 0.32

/** Almost straight on, as Alpha's, but facing left, towards the list (Henry): the right edge shows. */
const YAW = -0.2
const TILT = 0.03

interface Loaded {
  image: HTMLImageElement
  aspect: number
}

// Covers already decoded, by URL: the few around the selection, so moving through the list is instant.
const covers = new Map<string, Promise<Loaded | null>>()
const KEEP = 12

function loadCover(url: string): Promise<Loaded | null> {
  let found = covers.get(url)
  if (!found) {
    found = new Promise((resolve) => {
      const image = new Image()
      image.crossOrigin = 'anonymous'
      // Proportions within reason: a cover that reports a strange size can't make a sliver of a box.
      image.onload = () => {
        const aspect = image.naturalWidth / image.naturalHeight
        resolve(image.naturalWidth && image.naturalHeight ? { image, aspect: Math.min(1.9, Math.max(0.5, aspect)) } : null)
      }
      image.onerror = () => resolve(null)
      image.src = url
    })
    covers.set(url, found)
    // The oldest go first.
    while (covers.size > KEEP) covers.delete(covers.keys().next().value as string)
  }
  return found
}

/** Loads covers ahead of time (the games around the selection). */
export function preloadCovers(urls: (string | undefined)[]): void {
  for (const url of urls) if (url) void loadCover(url)
}

/** A soft dark ellipse, for the shadow under the box. */
function shadowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.5)')
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

/** A handheld's contact shadow: its footprint's rectangle, dark, its edges softened (the plane's 1.25 x its
 *  footprint, so the solid part just reaches the edges). */
function footprintShadow(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(14px)'
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.fillRect(30, 30, 196, 196)
  return new THREE.CanvasTexture(canvas)
}

interface Box {
  group: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  /** When it came in (ms). */
  since: number
  width: number
  height: number
  /** Centred on the screen (an album, an app) rather than on the tall boxes' top line. */
  centre: boolean
  /** Its own turn, when not the stage's. */
  yaw?: number
  /** Where it stands alone (the TV scene moves it from here). */
  home?: THREE.Vector3
  /** A new system's first case: kept out until it's known whether it stands before a TV (or this time's up). */
  hold?: number
}

/** A box for a cover: its size from the cover's proportions, its depth from the console. */
/**
 * Cases that aren't a game box (Henry): an album is a square sleeve, sharp-cornered, centred on the
 * screen; an app's tile is as wide as the widest cases (an album, an N64 box: 0.8), centred too, and
 * as thick as a DVD case (Video's): its own short height would make it a wafer. Everything else: a
 * rounded case, its top on the line the tall boxes share, its thickness from its height.
 */
const SHAPES: Record<string, { round: boolean; centre: boolean; width?: number; depth?: number }> = {
  music: { round: false, centre: true },
  app: { round: true, centre: true, width: 0.8, depth: 0.24 }
}
/** The screen's middle, in the canvas's world units (the canvas's middle sits 22px below it). */
const SCREEN_MIDDLE = 0.031

function makeBox(loaded: Loaded, platform: string): Box {
  const { image, aspect } = loaded
  // As big as the space allows: 1 high, or narrower for a wide box so it fits the width.
  // A wide or square box (N64, PlayStation) no wider than 0.8: it would crowd the screen's edge.
  const shape = SHAPES[platform]
  const height = shape?.width ? shape.width / aspect : Math.min(1, 0.8 / aspect)
  const width = height * aspect
  const depth = shape?.depth ?? height * (DEPTH[platform] ?? DEFAULT_DEPTH)
  const front = new THREE.Texture(image)
  front.colorSpace = THREE.SRGBColorSpace
  front.anisotropy = 4
  front.needsUpdate = true
  const textures: THREE.Texture[] = [front]
  // The case: the cover on its faces (unlit, so it keeps its own colours), its sides and rounded
  // rim black and lit, so they catch the light a little.
  const materials: THREE.Material[] = [
    new THREE.MeshBasicMaterial({ map: front }),
    new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.45, metalness: 0 })
  ]
  const mesh = new THREE.Mesh(roundedCase(width, height, depth, shape?.round ?? true), materials)
  const shadowMap = shadowTexture()
  textures.push(shadowMap)
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  materials.push(shadowMaterial)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.05, 0.12), shadowMaterial)
  shadow.position.set(0, -height / 2 - 0.1, -0.2)
  shadow.name = 'shadow'
  const group = new THREE.Group()
  group.add(shadow, mesh)
  mesh.name = 'box'
  return { group, materials, textures, since: performance.now(), width, height, centre: shape?.centre ?? false }
}

/** A disc system's game in its keep case (keepCase.ts), floating and shadowed as the plain boxes are. */
function makeKeepBox(made: ReturnType<typeof makeKeepCase>, centre = false): Box {
  const shadowMap = shadowTexture()
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(made.width * 1.05, 0.12), shadowMaterial)
  shadow.position.set(0, -made.height / 2 - 0.1, -0.2)
  shadow.name = 'shadow'
  made.object.name = 'box'
  const group = new THREE.Group()
  group.add(shadow, made.object)
  return {
    group,
    materials: [...made.materials, shadowMaterial],
    textures: [...made.textures, shadowMap],
    since: performance.now(),
    width: made.width,
    height: made.height,
    centre
  }
}

/**
 * A game case's shape, rounded as a DVD or PS3 case is (Henry): a rounded rectangle extruded to the
 * depth. Its faces (group 0) carry the cover, right to the edge; its sides (group 1) are black. Centred on the origin, the front facing +z.
 */
function roundedCase(width: number, height: number, depth: number, round = true): THREE.BufferGeometry {
  // No bevel: it ringed the cover with a black rim; the cover runs right to the rounded edge (Henry).
  const w = width
  const h = height
  const r = round ? Math.min(w, h) * 0.05 : 0.0001
  const shape = new THREE.Shape()
  shape.moveTo(r, 0)
  shape.lineTo(w - r, 0)
  shape.quadraticCurveTo(w, 0, w, r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(r, h)
  shape.quadraticCurveTo(0, h, 0, h - r)
  shape.lineTo(0, r)
  shape.quadraticCurveTo(0, 0, r, 0)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
  // The cover across the face: 0–1 over the shape (Extrude's own UVs are in shape units).
  const position = geometry.attributes.position
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / w, position.getY(i) / h)
  uv.needsUpdate = true
  geometry.center()
  return geometry
}

function dispose(box: Box): void {
  for (const m of box.materials) m.dispose()
  for (const t of box.textures) t.dispose()
  box.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
}

/** Game art: Screenshot: each of a game's pictures in play on the screen this long. */
const SHOT_MS = 5000

/** The video board's picture: a still (pixel art kept sharp when `snap`), and the clip that replaces it once it plays. */
export interface BoardMedia {
  still?: string
  /** More than one: the screen steps through them (Game art: Screenshot), the first being `still`. */
  stills?: string[]
  video?: string
  snap: boolean
}

interface Props {
  /** The selected game's cover (its card's), or none. */
  cover?: string
  /** No cover: a blank case instead of none, where its system's is a DVD case (the layouts with a case). */
  blankCase?: boolean
  /** Its title, for a keep case's spine. */
  title?: string
  platform: string
  /** The game's release year: which arcade cabinet (MAME's older games, the upright). */
  year?: number
  /** The video board's picture, or none (no board). */
  media?: BoardMedia | null
  /** Put away (a list view panel's out): not drawn, the clip paused. */
  hidden?: boolean
  /** Told when the TV scene comes in or goes (the list puts its turning model away while it's in). */
  onScene?: (inScene: boolean) => void
  /** The video board on its own (Game art: Video or Screenshot): larger, in the middle of the art's place. */
  soloBoard?: boolean
  /** An arcade game's logo (ES-DE's marquee), lit in its cabinet's sign; none, the board's logo. */
  marquee?: string
  /** The TV scene without its console (Game art: Screenshot, Henry 2026-12-13): the TV or handheld alone. */
  noConsole?: boolean
  /** Henry's stickers on a game's own cover (Settings → Theme → Stickers, or the tab's Filters); a blank case's either way. */
  stickers?: boolean
  /** The TV scene even with no clip (yet): the screenshot or a dark screen, never the case alone (Henry 2026-12-13). */
  tvScene?: boolean
}

/** How far the canvas runs past the frame the scene is laid out in (CSS .list-box), so shadows aren't cut off. */
const BLEED = { left: 320, bottom: 38 }

// The canvas spans both pieces (CSS .list-box): the box sits right of its centre, the video board
// in front of the box's lower left, as Alpha places them. World units: 1 = 702px at the box.
const BOX_X = 0.155
/** Every box shares a tall one's right edge and top (Henry: square and wide boxes too). */
const BOX_RIGHT = BOX_X + 0.355
const BOX_TOP = 0.5
/** The stage's lights' strengths, and the floor colour bounced up (the Studio set's amber). */
const STAGE_LIGHT = { ambient: 0.25, key: 3.2, bounce: 1.4, floor: 0x9a6a3c, fill: 0.9 }
/** The two-screen handhelds: their clips and stills are both screens, one over the other. */
const DUAL_SCREEN = new Set(['nds', 'n3ds'])
/** The systems whose clip plays on a flat, semi-transparent pane, not the rounded board (all of them, once it's right). */
const FLAT_BOARD = new Set(['nds'])
const FLAT_OPACITY = 0.82
/**
 * The TV scene (Henry 2026-12-12): with a clip to show, a system with a TV (tvSet's eras) pulls back to the TV
 * playing it, the case smaller, stood in front of it to the right; with none (poster only), the big case alone.
 */
/** Each TV: its width, its middle across and depth, and its turn; their feet all on the floor. */
const TV_FLOOR = -0.5
const TV: Record<TvKind, { width: number; x: number; z: number; yaw: number }> = {
  flat: { width: 1.26, x: -0.03, z: -0.5, yaw: -0.12 },
  // Set back (from -0.45) to make room for its console in front (Henry).
  crt80: { width: 0.78, x: -0.058, z: -0.75, yaw: -0.14 },
  // Set back (from -0.52) for its console, as the Hitachi.
  crt90: { width: 0.82, x: -0.06, z: -0.75, yaw: -0.14 },
  cabinet: { width: 0.48, x: -0.118, z: 0.12, yaw: -0.14 },
  upright: { width: 0.5, x: -0.1, z: 0.05, yaw: 0.5 },
  // In front of its box, to the right, covering the box's side, facing the viewer (Henry).
  gameboy: { width: 0.4, x: 0.16, z: 0.2, yaw: -0.05 },
  gameboycolor: { width: 0.38, x: 0.16, z: 0.2, yaw: -0.05 },
  gba: { width: 0.46, x: 0.2, z: 0.0, yaw: -0.05 },
  nds: { width: 0.56, x: 0.2, z: 0.0, yaw: -0.05 },
  // 15% larger (Henry).
  n3ds: { width: 0.64, x: 0.2, z: 0.15, yaw: -0.05 },
  // 1.7x, then 15% back (Henry).
  gamegear: { width: 0.89, x: 0.18, z: 0.1, yaw: -0.05 },
  // About 1.5x its box's height across, as the real ones (27 cm; the box 18 cm tall; Henry's reference photo).
  lynx: { width: 0.92, x: 0.13, z: 0.1, yaw: -0.05 },
  // About as wide as its UMD case is tall, as the real ones (17 cm); then both 15% back (Henry).
  psp: { width: 0.95, x: 0.07, z: 0.1, yaw: -0.05 },
  // As wide as the PSP (18 cm against its 17), before its smaller case.
  psvita: { width: 0.95, x: 0.07, z: 0.1, yaw: -0.05 },
  // 24 cm with its Joy-Cons, its case 17 cm tall: the case about 0.7 of its width (Henry 2026-12-12, from a photo).
  switch: { width: 0.92, x: 0.11, z: 0.1, yaw: -0.05 },
  // 30 cm across, its game's case 19 cm tall: about 1.6 times the case's height.
  steamdeck: { width: 0.98, x: 0.02, z: 0.1, yaw: -0.05 }
}
/** The case in the TV scene: its height, where it stands (its bottom on the floor), and its extra turn. */
const TV_CASE = { height: 0.56, width: 0.44, x: 0.26, z: 0.3, yaw: -0.18 }
/** The case before each TV: its size as a share of that (Henry: 10% smaller before the Hitachi, then 15% more), and a nudge across. */
const TV_CASE_SCALE: Partial<Record<TvKind, number>> = { flat: 0.765, crt80: 0.765, crt90: 0.765, cabinet: 0.48, upright: 0.48, gameboy: 1.03, gameboycolor: 1.03, gba: 1.03, nds: 0.9, n3ds: 0.9, gamegear: 1.2, lynx: 1, psp: 1.38, psvita: 1.2, switch: 1.32, steamdeck: 1.15 }
// More turn for the case, past TV_CASE.yaw (none yet).
/** The TV-scene kinds that are a handheld itself. */
const HANDHELDS = new Set<TvKind>(['gameboy', 'gameboycolor', 'gba', 'nds', 'n3ds'])
const TV_CASE_YAW: Partial<Record<TvKind, number>> = {}
/** A system's case larger in the scene than its shape allows (a wide box is held to a tall one's width), and moved
 *  across to keep it on the stage. */
// Saturn's long box a little in from the screen's right edge (Henry: the SNES box was cut off there).
const TV_CASE_BY_SYSTEM: Record<string, { scale: number; dx: number }> = { snes: { scale: 1.3, dx: -0.11 }, saturn: { scale: 1, dx: -0.04 } }
// The case further back (behind a handheld), past TV_CASE.z; or forward, in front of a wide console's end.
const TV_CASE_DZ: Partial<Record<TvKind, number>> = { crt80: 0.1, crt90: 0.1, gameboy: -0.45, gameboycolor: -0.45, gba: -0.65, nds: -0.65, n3ds: -0.65, gamegear: -0.65, lynx: -0.65, psp: -0.65, psvita: -0.65, switch: -0.65, steamdeck: -0.65 }
/** The arcade cabinets: no case in front (Henry 2026-12-13), the game's marquee lit on the cabinet instead. */
const NO_CASE = new Set<TvKind>(['cabinet', 'upright'])
const TV_CASE_DX: Partial<Record<TvKind, number>> = { flat: 0.042, crt80: 0.11, crt90: 0.11, cabinet: 0.06, upright: 0.06, gameboy: -0.52, gameboycolor: -0.52, gba: -0.5, nds: -0.5, n3ds: -0.5, gamegear: -0.72, lynx: -0.76, psp: -0.72, psvita: -0.72, switch: -0.75, steamdeck: -0.8 }
/**
 * The console itself in the TV scene (Henry 2026-12-12): its backdrop model on the floor to the TV's left, at its
 * real size beside the TV (the list's turning model put away meanwhile). By the system's tab: its model (PRODUCTS),
 * its real width in cm, a turn of its own to face the viewer, and a nudge back (dz) for a deep one.
 */
const SCENE_CONSOLES: Record<string, { product: string; cm: number; yaw?: number; dz?: number; dx?: number }> = {
  // Larger than their real 26 and 28 cm, as big as the others (Henry: they read too small beside them; the NES, tall for its width, 10% back).
  nes: { product: 'nes', cm: 30.6 },
  mastersystem: { product: 'mastersystem', cm: 36.5 },
  atari7800: { product: 'atari7800', cm: 33 },
  genesis: { product: 'genesis', cm: 34 },
  tg16: { product: 'tg16', cm: 35.6 },
  // A TurboGrafx-CD game: the TG16 it plugged into.
  tgcd: { product: 'tg16', cm: 35.6 },
  // The 90s, beside the PVM: about as big as each other too, rather than strictly to scale (the Dreamcast,
  // square, a little smaller). The Sega CD and 32X are the Genesis with them.
  // A little smaller, its wide box larger (Henry: the cartridge's box looked too small to fit it).
  // Left with its box (Henry: the box ran off the screen's right edge).
  snes: { product: 'snes', cm: 27, dx: -0.04 },
  // Stacked on the Genesis, tall: smaller, under the screen.
  segacd: { product: 'segacd', cm: 29 },
  neogeocd: { product: 'neogeocd', cm: 31 },
  // A tower, narrow across its front: smaller than to scale and turned to show its vented side, so it
  // doesn't hide the screen (to scale it stood nearly as tall as the PVM).
  pcfx: { product: 'pcfx', cm: 11.5, yaw: 0.2, dx: -0.02 },
  sega32x: { product: 'sega32x', cm: 27 },
  jaguar: { product: 'jaguar', cm: 30 },
  saturn: { product: 'saturn', cm: 32 },
  psx: { product: 'psx', cm: 32 },
  n64: { product: 'n64', cm: 31 },
  dreamcast: { product: 'dreamcast', cm: 28 },
  neogeo: { product: 'neogeo', cm: 34 },
  // Before the flat screen. The small cubes (GameCube, Wii, the Steam Machine) a little smaller than the rest.
  ps2: { product: 'ps2', cm: 30 },
  ps3: { product: 'ps3', cm: 29 },
  ps4: { product: 'ps4', cm: 28 },
  xbox: { product: 'xbox', cm: 32 },
  xbox360: { product: 'xbox360', cm: 30 },
  gamecube: { product: 'gamecube', cm: 22 },
  wii: { product: 'wii', cm: 22 },
  // Deep: set back, or its front ran off the bottom of the stage (Henry: it looked sunk into the floor).
  wiiu: { product: 'wiiu', cm: 25, dz: -0.1 },
  // The Steam Machine on a desktop, the Deck on a Deck (PRODUCTS.steam picks).
  // The Machine's front is its model's +x: turned a quarter to face out. A 15 cm cube; a little larger.
  steam: { product: 'steam', cm: 17, yaw: -Math.PI / 2 }
}
/** Where a TV's console stands (on the floor: its left end, so a wide one reaches towards the TV, never off the
 *  stage), its turn, and the TV's own width in cm, for scale. */
const CONSOLE_SPOT: Partial<Record<TvKind, { x: number; z: number; yaw: number; tvCm: number }>> = {
  // 15% larger than to scale (Henry): the TV taken as 39 cm, not 45.
  crt80: { x: -0.62, z: 0.22, yaw: 0.3, tvCm: 39 },
  // The same scale as the Hitachi's (it's 0.82 wide to the Hitachi's 0.78).
  crt90: { x: -0.62, z: 0.22, yaw: 0.3, tvCm: 41 },
  // The same scale again (1.26 wide: 63 cm).
  flat: { x: -0.62, z: 0.22, yaw: 0.3, tvCm: 63 }
}
const BOARD = { x: -0.16, y: -0.24, z: 0.34, w: 0.73, h: 0.54, d: 0.13 }
/** The board alone: where the pair's middle is, half as big again. */
const SOLO = { x: 0.02, y: 0.0, z: 0.1, scale: 1.5 }

/** The box, in its own canvas: restarted on a fresh one after the GPU resets (sleep). */
export function BoxStage(props: Props) {
  const generation = useGpuGeneration()
  return <BoxCanvas key={generation} {...props} />
}

function BoxCanvas({ cover, blankCase = false, title = '', platform, year, media = null, hidden = false, soloBoard = false, onScene, marquee, noConsole = false, stickers = true, tvScene = false }: Props) {
  const stickersRef = useRef(stickers)
  stickersRef.current = stickers
  const noConsoleRef = useRef(noConsole)
  noConsoleRef.current = noConsole
  const marqueeRef = useRef(marquee)
  marqueeRef.current = marquee
  const onSceneRef = useRef(onScene)
  onSceneRef.current = onScene
  const soloRef = useRef(soloBoard)
  soloRef.current = soloBoard
  const platformRef = useRef(platform)
  platformRef.current = platform
  const tvRef = useRef<TvKind | null>(null)
  const yearRef = useRef(year)
  yearRef.current = year
  // The TV scene whether or not the game has a clip (yet), its screenshot or a dark screen instead, where the art asks for it
  // (tvScene) and always for the arcade cabinets: the old case-and-board scene never shows between games (Henry 2026-12-13).
  const era = soloBoard ? null : tvFor(platform, year)
  tvRef.current = era && (media || tvScene || NO_CASE.has(era)) ? era : null
  const hiddenRef = useRef(hidden)
  hiddenRef.current = hidden
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const show = useRef<(cover: string | undefined, platform: string, title: string, blank: boolean) => void>(() => undefined)
  const showMedia = useRef<(media: BoardMedia | null) => void>(() => undefined)
  const redraw = useRef<() => void>(() => undefined)

  useEffect(() => {
    const canvas = canvasRef.current!
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(1)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    // Real soft shadows in the TV scene, as the Studio set's (its VSM, radius 4).
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.VSMShadowMap
    const scene = new THREE.Scene()
    // Framed for the 930×960 the scene was laid out in; the canvas bleeds past it left and down (CSS .list-box),
    // drawn as more of the same view rather than a wider one, so nothing moves.
    const frameW = canvas.clientWidth - BLEED.left
    const frameH = canvas.clientHeight - BLEED.bottom
    const camera = new THREE.PerspectiveCamera(30, frameW / frameH, 0.1, 20)
    camera.setViewOffset(frameW, frameH, -BLEED.left, 0, canvas.clientWidth, canvas.clientHeight)
    // A little to the right of and above the board, looking at it: the cover faces left (towards
    // the list), its right and top edges just show.
    camera.position.set(0.22, 0.3, 2.55)
    camera.lookAt(0, 0, 0)
    // Lit as the Studio set is (its Mark's lights, Henry 2026-12-12: the objects looked pasted on): a strong
    // light from overhead, a touch right and behind; little ambient; the amber floor's warmth bounced up from
    // below; a soft warm fill from the front so faces still read. The same for every backdrop.
    scene.add(new THREE.AmbientLight(0xffffff, STAGE_LIGHT.ambient))
    const key = new THREE.DirectionalLight(0xffffff, STAGE_LIGHT.key)
    key.position.set(0.5, 3, -0.55)
    key.target.position.set(0, TV_FLOOR, 0)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 1, far: 6 })
    key.shadow.radius = 4
    key.shadow.blurSamples = 16
    key.shadow.bias = -0.0005
    scene.add(key, key.target)
    // The floor the TV and the case stand on: shows only their shadows (the Studio set's way).
    const floorMaterial = new THREE.ShadowMaterial({ opacity: 0 })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), floorMaterial)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = TV_FLOOR + 0.001
    floor.receiveShadow = true
    floor.visible = false
    scene.add(floor)
    scene.add(new THREE.HemisphereLight(0x000000, STAGE_LIGHT.floor, STAGE_LIGHT.bounce))
    const fill = new THREE.DirectionalLight(0xffe6c8, STAGE_LIGHT.fill)
    fill.position.set(0.6, 0.5, 3)
    scene.add(fill)

    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const boxes: Box[] = []
    let wanted = ''
    let dirty = true

    // The keep cases' reflections: a soft studio room, made the first time one's shown.
    let room: THREE.Texture | null = null
    const roomTexture = (): THREE.Texture => {
      if (!room) {
        const pmrem = new THREE.PMREMGenerator(renderer)
        room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        pmrem.dispose()
      }
      return room
    }

    // The TVs, each loaded the first time a system wants it, hidden until the scene does.
    let disposed = false
    const tvs = new Map<TvKind, TvSet>()
    // The system whose console the scene shows: the tab's (dev: window.__sceneAs, to try one with no games here).
    const sceneSystem = (): string => (import.meta.env.DEV && (window as unknown as { __sceneAs?: string }).__sceneAs) || platformRef.current
    // Each system's console for the scene, loaded the first time its tab's TV is.
    const consoles = new Map<string, THREE.Object3D | null>()
    const tvLoading = new Set<TvKind>()
    const tvShadows: { dispose: () => void }[] = []
    // Dev only: the stage's scene, to look into from the console.
    if (import.meta.env.DEV) (window as unknown as { __stage: unknown }).__stage = { scene, tvs, consoles, camera, board: () => shown }
    let tv: TvSet | null = null
    /** Which sign the cabinet's marquee shows (its cabinet, board and logo). */
    let marqueeKey = ''
    let sceneWas = false
    let tvSystemWas = platformRef.current
    let tvMix = 0
    const wantTv = (kind: TvKind): void => {
      if (tvLoading.has(kind)) return
      tvLoading.add(kind)
      void loadTv(kind).then((model) => {
        if (!model || disposed) return
        const set = makeTv(kind, model, roomTexture())
        // Its footprint in its own space, before it's placed.
        const foot = new THREE.Box3().setFromObject(set.object)
        const at = TV[kind]
        const scale = at.width / set.width
        set.object.scale.setScalar(scale)
        set.object.position.set(at.x, TV_FLOOR - set.bottom * scale, at.z)
        set.object.rotation.y = at.yaw
        set.object.traverse((o) => (o.castShadow = true))
        // A soft shadow lying on the floor under it (the case's upright one hid behind a TV's depth).
        const handheld = HANDHELDS.has(kind)
        const shadowMap = handheld ? footprintShadow() : shadowTexture()
        // Now only the contact darkness right under it; the cast shadow comes from the key light.
        // A handheld's fits its own footprint, darker (Henry: the GBA SP's barely showed under its base, the TV's
        // size centred on its middle, which the open lid pulls back).
        const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: handheld ? 1 : 0.8 })
        const shadow = new THREE.Mesh(
          handheld
            ? new THREE.PlaneGeometry((foot.max.x - foot.min.x) * 1.25, (foot.max.z - foot.min.z) * 1.2)
            : new THREE.PlaneGeometry(set.width * 1.35, set.width * 1.1),
          shadowMaterial
        )
        shadow.rotation.x = -Math.PI / 2
        shadow.position.set(
          handheld ? (foot.min.x + foot.max.x) / 2 : 0,
          // Above the shadow-catching floor (TV_FLOOR + 0.001), which hid a handheld's (a small set's 0.002 widths fell under it).
          set.bottom + Math.max(0.002 * set.width, 0.003 / scale),
          handheld ? (foot.min.z + foot.max.z) / 2 : 0
        )
        set.object.add(shadow)
        tvShadows.push(shadowMap, shadowMaterial, shadow.geometry)
        set.object.visible = false
        scene.add(set.object)
        tvs.set(kind, set)
        dirty = true
      })
    }

    const wantConsole = (platform: string, kind: TvKind): void => {
      const entry = SCENE_CONSOLES[platform]
      const spot = CONSOLE_SPOT[kind]
      const product = entry && PRODUCTS[entry.product]
      if (!entry || !spot || !product || consoles.has(platform)) return
      consoles.set(platform, null)
      void loadConsole(product)
        .then((model) => {
          if (disposed) return
          const foot = new THREE.Box3().setFromObject(model)
          const size = foot.getSize(new THREE.Vector3())
          const scale = ((entry.cm / spot.tvCm) * TV[kind].width) / size.x
          const holder = new THREE.Group()
          model.position.set(-(foot.min.x + foot.max.x) / 2, -foot.min.y, -(foot.min.z + foot.max.z) / 2)
          holder.add(model)
          // The contact darkness under it, as a handheld's: its own footprint.
          const shadowMap = footprintShadow()
          const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
          const shadow = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.25, size.z * 1.2), shadowMaterial)
          shadow.rotation.x = -Math.PI / 2
          shadow.position.y = Math.max(0.002 * size.x, 0.003 / scale)
          holder.add(shadow)
          tvShadows.push(shadowMap, shadowMaterial, shadow.geometry)
          model.traverse((o) => (o.castShadow = true))
          holder.scale.setScalar(scale)
          const turn = spot.yaw + (entry.yaw ?? 0)
          // Its left end at the spot: half its turned width across from it.
          const half = ((Math.abs(Math.cos(turn)) * size.x + Math.abs(Math.sin(turn)) * size.z) / 2) * scale
          holder.position.set(spot.x + half + (entry.dx ?? 0), TV_FLOOR, spot.z + (entry.dz ?? 0))
          holder.rotation.y = turn
          holder.visible = false
          scene.add(holder)
          consoles.set(platform, holder)
          dirty = true
        })
        .catch((err) => console.warn(`scene console ${platform}:`, err))
    }

    let shownConsole: string | null = null
    show.current = (url, console, title, blank) => {
      const id = `${url ?? ''}|${console}|${title}|${blank}|${stickersRef.current}`
      if (id === wanted) return
      wanted = id
      // One board at a time (fading ones overlapped and showed through each other when moving
      // fast): the shown one stays until the new cover's ready, then they swap at once, as Alpha's
      // instant fade. No cover: none.
      const swap = (next: Box | null): void => {
        for (const box of boxes.splice(0)) {
          scene.remove(box.group)
          dispose(box)
        }
        if (next) {
          // Its system has a TV and a clip may be coming: wait for it, so the case doesn't show in the poster
          // layout and then move (Henry).
          if (fresh && tvFor(console) && !soloRef.current) {
            next.hold = performance.now() + 1500
            next.group.visible = false
          }
          next.group.position.set(BOX_RIGHT - next.width / 2, next.centre ? SCREEN_MIDDLE : BOX_TOP - next.height / 2, 0)
          next.home = next.group.position.clone()
          boxes.push(next)
          scene.add(next.group)
        }
        dirty = true
      }
      const look = keepCaseFor(console)
      // No cover: a DVD or jewel case stands empty, a DVD case's under its clear sleeve (Henry 2026-12-12); anyone else's, none.
      // A tape: in one of the stock blank sleeves.
      const blankModel = look?.model === 'keep' || look?.model === 'jewel' || look?.model === 'vhs' ? look.model : null
      if (!url && !(blank && (blankModel || console === 'music' || isCardboard(console) || isClamshell(console)))) return swap(null)
      // Another system (a tab changed): the last one's case goes at once, not when the new cover's in (Henry:
      // the previous scene showed first). Scrolling one list keeps the old case until the new one's ready.
      const fresh = console !== shownConsole
      if (fresh) swap(null)
      shownConsole = console
      // A Sega clamshell's: the black case under its clear sleeve.
      // Every blank case with Henry's stickers on (stickers.ts), once they're on.
      const stuck = (made: KeepCase, then: (made: KeepCase) => void, noBoxes = true): void => {
        void withStickers(made, title, noBoxes).then((m) => (wanted === id ? then(m) : undefined))
      }
      // A game's own cover gets them too, a badge and its price, never a no-box sticker (Henry 2026-12-13).
      const covered = (made: KeepCase, then: (made: KeepCase) => void): void => (stickersRef.current ? stuck(made, then, false) : then(made))
      if (!url && isClamshell(console)) return stuck(makeClamshell(null, title, Math.min(1, 0.8 / CLAMSHELL_ASPECT), roomTexture()), (m) => swap({ ...makeKeepBox(m), yaw: CLAMSHELL_YAW }))
      // An album's: a record with a white label in a worn black jacket.
      if (!url && console === 'music') {
        void blankJacket(title).then((jacket) => {
          if (wanted !== id) return
          if (!jacket) return swap(null)
          stuck(makeRecord(jacket, title, 0.8 / (1 + DISC_OUT), roomTexture(), WHITE_LABEL), (m) => swap(makeKeepBox(m, true)))
        })
        return
      }
      if (!url && isCardboard(console)) {
        // A cartridge game's: a plain box of black paper, the system and title down its side as ever.
        const aspect = blankBoxAspect(console)
        void Promise.all([blankPaper(title, aspect), loadCardboardLogo(console)]).then(([paper, logo]) => {
          if (wanted !== id) return
          if (!paper) return swap(null)
          const height = Math.min(1, 0.8 / aspect)
          stuck(makeCardboardBox(paper, console, title, height * aspect, height, height * (DEPTH[console] ?? DEFAULT_DEPTH), logo), (m) => swap(makeKeepBox(m, SHAPES[console]?.centre ?? false)))
        })
        return
      }
      if (!url) {
        void Promise.all([loadKeepCase(blankModel ?? 'keep'), blankModel === 'vhs' ? blankSleeve(title) : undefined]).then(([model, stock]) => {
          if (wanted !== id) return
          if (blankModel === 'vhs' && !stock) return swap(null)
          if (!model || !look) return swap(null)
          stuck(makeKeepCase(model, look, null, title, roomTexture(), stock ?? undefined), (m) => swap(makeKeepBox(m)))
        })
        return
      }
      void Promise.all([loadCover(url), look ? loadKeepCase(look.model) : null, isCardboard(console) ? loadCardboardLogo(console) : null]).then(async ([loaded, model, logo]) => {
        if (wanted !== id) return
        // A clear spine bar's print (PlayStation's, Dreamcast's), chosen by the cover.
        const print = await spinePrintFor(look, loaded?.image ?? null)
        if (wanted !== id) return
        if (!loaded) return swap(null)
        // A disc system's case when the model's here; else (anyone else's build) the plain box.
        // An album: its record, half out of its jacket, in a clear sleeve (as wide as the square sleeve was).
        // Sega's plastic clamshell: its own proportions, the cover cropped to them.
        if (isClamshell(console)) return covered(makeClamshell(loaded.image, title, Math.min(1, 0.8 / CLAMSHELL_ASPECT), roomTexture()), (m) => swap({ ...makeKeepBox(m), yaw: CLAMSHELL_YAW }))
        // A cartridge system's cardboard box: today's size and depth, printed card.
        if (isCardboard(console)) {
          const height = Math.min(1, 0.8 / loaded.aspect)
          return covered(makeCardboardBox(loaded.image, console, title, height * loaded.aspect, height, height * (DEPTH[console] ?? DEFAULT_DEPTH), logo), (m) => swap(makeKeepBox(m, SHAPES[console]?.centre ?? false)))
        }
        if (console === 'music') return swap(makeKeepBox(makeRecord(loaded.image, title, 0.8 / (1 + DISC_OUT), roomTexture()), true))
        if (!look || !model) return swap(makeBox(loaded, console))
        const made = makeKeepCase(model, look, loaded.image, title, roomTexture(), undefined, print)
        // Games' cases only: a film's tape sleeve stays as printed.
        if (look.model === 'vhs') return swap(makeKeepBox(made))
        covered(made, (m) => swap(makeKeepBox(m)))
      })
    }

    // The video board: a rounded case like the box (Henry: flat page panels couldn't round its
    // corners), the still on its front until the clip plays, then the clip (a VideoTexture of a
    // muted, looping <video> kept off the page).
    const clip = document.createElement('video')
    clip.muted = true
    clip.loop = true
    clip.playsInline = true
    clip.crossOrigin = 'anonymous'
    type Board = { group: THREE.Group; face: THREE.MeshBasicMaterial; side: THREE.Material; geometry: THREE.BufferGeometry; textures: THREE.Texture[] }
    // The board shown, and the next one, built but kept out of sight until it has a picture (so
    // the board never shows blank while the cursor moves).
    let board: Board | null = null
    let shown: Board | null = null
    let boardWanted = ''
    const drop = (b: Board | null): void => {
      if (!b) return
      scene.remove(b.group)
      b.geometry.dispose()
      b.face.dispose()
      b.side.dispose()
      for (const t of b.textures) t.dispose()
    }
    const dropBoard = (): void => {
      if (board !== shown) drop(board)
      drop(shown)
      board = shown = null
    }
    const setFace = (texture: THREE.Texture, snap: boolean, w: number, h: number): void => {
      if (!board) return
      texture.colorSpace = THREE.SRGBColorSpace
      // A DS's clip or still with both screens stacked (taller than wide): only the top screen shown (Henry), as
      // the Cathode theme did; the board's 4:3 is the top screen's own shape.
      if (DUAL_SCREEN.has(platformRef.current) && h > w) {
        texture.repeat.set(1, 0.5)
        texture.offset.set(0, 0.5)
      }
      if (snap) texture.magFilter = THREE.NearestFilter
      board.textures.push(texture)
      board.face.map = texture
      board.face.color.set(0xffffff)
      board.face.needsUpdate = true
      // Its first picture: it takes the shown board's place.
      if (shown !== board) {
        drop(shown)
        shown = board
        board.group.visible = true
      }
      dirty = true
    }
    let clipFor = ''
    // Game art: Screenshot's slideshow: the next picture every SHOT_MS.
    let stepping: ReturnType<typeof setInterval> | undefined
    const onPlaying = (): void => {
      if (board && clipFor === boardWanted && !(board.face.map instanceof THREE.VideoTexture)) setFace(new THREE.VideoTexture(clip), false, clip.videoWidth, clip.videoHeight)
    }
    clip.addEventListener('playing', onPlaying)
    showMedia.current = (next) => {
      const id = next ? `${next.still ?? ''}|${next.video ?? ''}` : ''
      if (id === boardWanted) return
      boardWanted = id
      clearInterval(stepping)
      // The one waiting for a picture goes; the shown one stays until the new one has its own, but black (Henry):
      // the last game's clip mustn't linger while the list scrolls on.
      if (board && board !== shown) drop(board)
      board = null
      if (shown?.face.map) {
        shown.face.map = null
        shown.face.color.set(0x000000)
        shown.face.needsUpdate = true
        dirty = true
      }
      clip.pause()
      clip.removeAttribute('src')
      if (!next || (!next.still && !next.video)) {
        dropBoard()
        return void (dirty = true)
      }
      // A flat, see-through pane, square-cornered (Henry: trying it on the DS first); else the rounded board.
      const flat = FLAT_BOARD.has(platformRef.current)
      const face = new THREE.MeshBasicMaterial(flat ? { color: 0x000000, transparent: true, opacity: FLAT_OPACITY, depthWrite: false } : { color: 0x000000 })
      const side = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.45, metalness: 0 })
      const geometry = flat ? new THREE.PlaneGeometry(BOARD.w, BOARD.h) : roundedCase(BOARD.w, BOARD.h, BOARD.d)
      const mesh = new THREE.Mesh(geometry, flat ? face : [face, side])
      if (flat) mesh.renderOrder = 4
      const group = new THREE.Group()
      group.add(mesh)
      group.position.set(BOARD.x, BOARD.y, BOARD.z)
      group.rotation.set(TILT, YAW, 0)
      group.visible = false
      board = { group, face, side, geometry, textures: [] }
      scene.add(group)
      if (next.still) {
        void loadCover(next.still).then((loaded) => {
          if (!loaded || boardWanted !== id || !board) return
          // Not over the clip if that's already playing.
          if (board.face.map instanceof THREE.VideoTexture) return
          const texture = new THREE.Texture(loaded.image)
          texture.needsUpdate = true
          setFace(texture, next.snap, loaded.image.naturalWidth, loaded.image.naturalHeight)
        })
      }
      const stills = next.stills
      if (stills && stills.length > 1) {
        let at = 0
        stepping = setInterval(() => {
          at = (at + 1) % stills.length
          void loadCover(stills[at]).then((loaded) => {
            if (!loaded || boardWanted !== id || !board || board !== shown) return
            const was = board.face.map
            const texture = new THREE.Texture(loaded.image)
            texture.needsUpdate = true
            setFace(texture, next.snap, loaded.image.naturalWidth, loaded.image.naturalHeight)
            // The last one's freed: the board would otherwise hold every picture it had shown.
            if (was && was !== texture) {
              was.dispose()
              board.textures = board.textures.filter((t) => t !== was)
            }
          })
        }, SHOT_MS)
      }
      if (next.video) {
        clipFor = id
        clip.src = next.video
        if (!hiddenRef.current && !paused) void clip.play().catch(() => undefined)
      }
    }

    redraw.current = () => {
      dirty = true
    }

    const due = pacer(30)
    let frame = 0
    let paused = document.hidden
    const draw = (now: number): void => {
      frame = requestAnimationFrame(draw)
      // Put away (a panel out): the clip waits too; back, it plays on.
      if (hiddenRef.current) {
        if (!clip.paused) clip.pause()
        return
      }
      if (!paused && clip.paused && clip.getAttribute('src')) void clip.play().catch(() => undefined)
      if (paused || !due(now)) return
      const moving = !calm.matches
      let animating = false
      // The TV scene coming in or going: eased, quickly (at once with reduced motion).
      const kind = tvRef.current
      // The system's TV loads as its tab opens, not only once a game with a clip comes up (the first may have none).
      const era = soloRef.current ? null : tvFor(platformRef.current, yearRef.current)
      if (era) wantTv(era)
      if (kind) wantTv(kind)
      // On the Arcade tab, both cabinets from the start: neither is waited for when the list moves between eras.
      if (era && NO_CASE.has(era)) for (const cabinet of NO_CASE) wantTv(cabinet)
      if (era) wantConsole(sceneSystem(), era)
      // The set changes only once the scene's out (or straight away when it isn't in).
      // Another system (a tab changed) wanting another TV, or none: the old one goes at once rather than fading
      // out first. The same system's art choice changing still eases it out.
      const tvSystem = platformRef.current
      if (tv && tv.kind !== kind && tvSystem !== tvSystemWas) {
        tv.object.visible = false
        tv = null
        tvMix = 0
        dirty = true
      }
      tvSystemWas = tvSystem
      // One cabinet for another (an older game, a newer one): straight across, the scene staying in.
      if (tv && kind && tv.kind !== kind && NO_CASE.has(tv.kind) && NO_CASE.has(kind) && tvs.has(kind)) {
        tv.object.visible = false
        tv = tvs.get(kind)!
        dirty = true
      }
      if (kind && tvs.has(kind) && (tvMix === 0 || !tv)) tv = tvs.get(kind)!
      const tvWant = kind && tv?.kind === kind ? 1 : 0
      if (tvMix !== tvWant) {
        tvMix = moving ? Math.max(0, Math.min(1, tvMix + (tvWant ? 0.09 : -0.09))) : tvWant
        animating = true
      }
      // A held case: straight into the TV scene once its TV's in, or out as it is when the clip doesn't come.
      let holding = false
      for (const box of boxes) {
        if (box.hold === undefined) continue
        if (tvWant) tvMix = 1
        // Its TV still loading (the first time): a while longer.
        const loading = kind !== null && tvLoading.has(kind) && now < box.hold + 2500
        if (tvWant || (now > box.hold && !loading)) {
          box.hold = undefined
          box.group.visible = true
        } else holding = true
        animating = true
      }
      const ease = tvMix * tvMix * (3 - 2 * tvMix)
      for (const box of [...boxes]) {
        const mesh = box.group.getObjectByName('box')!
        const shadow = box.group.getObjectByName('shadow')!
        // Floating: a slow bob and a gentle sway, the shadow under it growing as it sinks; still in the TV scene,
        // where it stands on the floor (Henry).
        const bob = moving ? Math.sin(now / 1300) * 0.018 * (1 - ease) : 0
        const sway = moving ? Math.sin(now / 2600) * 0.025 * (1 - ease) : 0
        mesh.position.y = bob
        mesh.rotation.set(TILT, (box.yaw ?? YAW) + (TV_CASE.yaw + (TV_CASE_YAW[tv?.kind ?? 'flat'] ?? 0)) * ease + sway, 0)
        // In the TV scene: smaller, in front of the TV to the right, its bottom on the floor.
        if (box.home) {
          // As tall as a tall case, no wider than one (a wide box, an SNES's, smaller).
          const size = Math.min(TV_CASE.height / box.height, TV_CASE.width / box.width) * (TV_CASE_SCALE[tv?.kind ?? 'flat'] ?? 1) * (TV_CASE_BY_SYSTEM[platformRef.current]?.scale ?? 1)
          // An arcade cabinet: the case shrinks away as it comes in.
          const gone = NO_CASE.has(tv?.kind ?? 'flat') ? ease : 0
          const k = (1 + (size - 1) * ease) * (1 - gone)
          box.group.scale.setScalar(Math.max(k, 1e-4))
          if (gone > 0.999) box.group.visible = false
          else if (box.hold === undefined) box.group.visible = true
          box.group.position.set(
            box.home.x + (TV_CASE.x + (TV_CASE_DX[tv?.kind ?? 'flat'] ?? 0) + (TV_CASE_BY_SYSTEM[platformRef.current]?.dx ?? 0) - box.home.x) * ease,
            box.home.y + (TV_FLOOR + (box.height * size) / 2 - box.home.y) * ease,
            box.home.z + (TV_CASE.z + (TV_CASE_DZ[tv?.kind ?? 'flat'] ?? 0) - box.home.z) * ease
          )
        }
        shadow.scale.set(1 - bob * 4, 1, 1)
        if (!box.group.userData.casts) {
          mesh.traverse((o) => (o.castShadow = true))
          box.group.userData.casts = true
        }
        if (moving) animating = true
      }
      // The board where it belongs: beside the box, or alone in the middle, larger.
      if (shown) {
        const solo = soloRef.current
        shown.group.position.set(solo ? SOLO.x : BOARD.x, solo ? SOLO.y : BOARD.y, solo ? SOLO.z : BOARD.z)
        shown.group.scale.setScalar(solo ? SOLO.scale : 1)
      }
      // The TV: in when the scene's more than half in; the board's picture on its screen, the board itself away.
      for (const set of tvs.values()) if (set !== tv) set.object.visible = false
      if (tv) {
        tv.object.visible = ease > 0.5
        const map = ease > 0.5 ? (shown?.face.map ?? null) : null
        if (map !== tv.picture.material.map) {
          tv.picture.material.map = map
          tv.picture.material.color.set(map ? 0xffffff : 0x000000)
          tv.picture.material.needsUpdate = true
          const image = map?.image as (HTMLVideoElement & HTMLImageElement) | undefined
          const w = image?.videoWidth || image?.naturalWidth
          const h = image?.videoHeight || image?.naturalHeight
          if (w && h) tv.fit(w / h)
        }
      }
      // The board on its own only when it's asked for (Game art: Video), or where there's no TV for it: a system with
      // a TV shows its clip on the TV, never the old case-and-board scene while the TV comes in (Henry 2026-12-13).
      if (shown) shown.group.visible = ease <= 0.5 && !holding && (soloRef.current || !tvFor(platformRef.current, yearRef.current))
      // An arcade cabinet's sign: the game's marquee, drawn once it changes (the cabinet's own until then).
      if (tv?.marquee) {
        const want = `${tv.kind}|${platformRef.current}|${marqueeRef.current ?? ''}`
        if (want !== marqueeKey) {
          marqueeKey = want
          const sign = tv.marquee
          void marqueeTexture(marqueeRef.current, platformRef.current, tv.marqueeAspect).then((texture) => {
            if (marqueeKey !== want) return texture.dispose()
            sign.map?.dispose()
            sign.map = texture
            sign.color.set(0xffffff)
            sign.needsUpdate = true
            dirty = true
          })
        }
      }
      // Its console beside it, with it.
      for (const [platform, holder] of consoles) {
        const was = holder?.visible
        if (holder) holder.visible = !!tv && tv.object.visible && platform === sceneSystem() && !noConsoleRef.current
        if (holder && holder.visible !== was) dirty = true
      }
      const sceneIn = !!tv && tv.object.visible
      if (sceneIn !== sceneWas) {
        sceneWas = sceneIn
        onSceneRef.current?.(sceneIn)
      }
      floor.visible = ease > 0
      floorMaterial.opacity = 0.55 * ease
      // A clip playing: every frame drawn (its texture updates as it plays).
      if (board?.face.map instanceof THREE.VideoTexture && !clip.paused) animating = true
      if (!animating && !dirty) return
      dirty = false
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(draw)

    // Not while the window's hidden or a game is in front of it.
    const pause = (): void => {
      paused = true
      clip.pause()
    }
    const resume = (): void => {
      paused = document.hidden
      dirty = true
      if (!paused && !hiddenRef.current && clip.src) void clip.play().catch(() => undefined)
    }
    window.addEventListener('blur', pause)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)

    return () => {
      disposed = true
      for (const set of tvs.values()) set.dispose()
      for (const d of tvShadows) d.dispose()
      for (const holder of consoles.values()) holder?.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      onSceneRef.current?.(false)
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
      for (const box of boxes) dispose(box)
      room?.dispose()
      dropBoard()
      clearInterval(stepping)
      clip.removeEventListener('playing', onPlaying)
      clip.pause()
      clip.removeAttribute('src')
      floor.geometry.dispose()
      floorMaterial.dispose()
      renderer.dispose()
      markReleased(canvas)
      renderer.forceContextLoss()
      show.current = () => undefined
      showMedia.current = () => undefined
    }
  }, [])

  useEffect(() => {
    show.current(cover, platform, title, blankCase)
  }, [cover, platform, title, blankCase, stickers])
  useEffect(() => {
    showMedia.current(media)
  }, [media])
  // The art choice changed: drawn again (a still alone doesn't redraw by itself).
  useEffect(() => {
    redraw.current()
  }, [soloBoard])


  return <canvas ref={canvasRef} className={`list-box${hidden ? ' away' : ''}`} aria-hidden="true" />
}
