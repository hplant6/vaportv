import * as THREE from 'three'
import { paintBack, type KeepCase } from './keepCase'

// The cartridge systems' cardboard boxes (Henry 2026-12-11, docs/physical-media-plan.md: the cardboard family),
// built here, no model: a square-edged box, the cover printed on the front with a little paper grain and the
// wear real card gets at its edges and corners; its sides printed in the colour the cover's art runs off its own
// right edge in (as box art wraps round), the system's name at the top and the title down the side, which is
// the edge that's seen; a flap seam on the top and bottom; a back from the cover.

/** The cardboard systems, and the name printed at the top of the side. */
const SYSTEMS: Record<string, string> = {
  nes: 'NES',
  snes: 'SUPER NES',
  n64: 'NINTENDO 64',
  gb: 'GAME BOY',
  gbc: 'GAME BOY COLOR',
  gba: 'GAME BOY ADVANCE',
  lynx: 'LYNX',
  // Cardboard (Henry 2026-12-12), its shape the cover art's.
  gamegear: 'GAME GEAR',
  atari7800: 'ATARI 7800',
  jaguar: 'JAGUAR',
  atarijaguar: 'JAGUAR',
  tg16: 'TURBOGRAFX-16',
  // Not game boxes, but boxed the same way (Henry 2026-12-12).
  arcade: 'ARCADE',
  // The Arcade tab's other boards (its games carry their board, not 'arcade'): the same box, the board named.
  cps: 'CAPCOM CPS',
  model2: 'SEGA MODEL 2',
  model3: 'SEGA MODEL 3',
  naomi: 'NAOMI',
  naomi2: 'NAOMI 2',
  atomiswave: 'ATOMISWAVE',
  app: 'APP'
}

export function isCardboard(platform: string): boolean {
  return platform in SYSTEMS
}

// The systems' logos (white, the ES-DE Alpha theme's, as the sidebar's), printed on the side in the name's place
// (Henry 2026-12-12); the name's still printed where a system has none.
// Their SVGs' own text (fetching their URLs failed in the app), loaded as each's first wanted.
const LOGO_SVGS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/logos/*.svg', { query: '?raw', import: 'default' })).map(([path, load]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    load
  ])
)
/** A system whose logo is filed under another name. */
const LOGO_AS: Record<string, string> = {
  atarijaguar: 'jaguar',
  arcade: 'arcade-arcade',
  cps: 'arcade-cps2',
  model2: 'arcade-model2',
  model3: 'arcade-model3',
  naomi: 'arcade-naomi',
  naomi2: 'arcade-naomi2',
  atomiswave: 'arcade-atomiswave'
}
const logos = new Map<string, Promise<HTMLImageElement | null>>()

/** A system's logo, ready to print (null if it has none, or it won't load). Its SVG is sized from its viewBox
 *  first, as one with only a viewBox has no size of its own to draw at. */
export function loadCardboardLogo(platform: string): Promise<HTMLImageElement | null> {
  const name = LOGO_AS[platform] ?? platform
  const load = LOGO_SVGS[name]
  if (!load) return Promise.resolve(null)
  let logo = logos.get(name)
  if (!logo) {
    logo = load()
      .then((svg) => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
        const root = doc.documentElement
        const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
        const w = box[2] || parseFloat(root.getAttribute('width') ?? '') || 300
        const h = box[3] || parseFloat(root.getAttribute('height') ?? '') || 100
        root.setAttribute('width', String(1024))
        root.setAttribute('height', String((1024 * h) / w))
        // A data: URL (the page's CSP allows those for images, not blob:).
        const image = new Image()
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc))
        return image.decode().then(() => image)
      })
      .catch(() => null)
    logos.set(name, logo)
  }
  return logo
}

const fonts = (): { display: string; body: string } => {
  const css = getComputedStyle(document.documentElement)
  return { display: css.getPropertyValue('--font-display').trim() || 'sans-serif', body: css.getPropertyValue('--font-body').trim() || 'sans-serif' }
}

/** A seeded random, so a box's wear doesn't change each time it's drawn. */
export function seeded(text: string): () => number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

/** The colour the cover's art has along its right edge (where it would wrap onto the side). */
function edgeColour(image: HTMLImageElement): [number, number, number] {
  const c = document.createElement('canvas')
  c.width = 1
  c.height = 1
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const w = image.naturalWidth
  ctx.drawImage(image, w * 0.96, 0, w * 0.04, image.naturalHeight, 0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

/** Paper grain and worn edges over a printed face: fine noise, white scuffs along the edges, heavier at the corners. */
function weather(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, edges = true): void {
  ctx.save()
  // Grain: tiny light and dark flecks.
  for (let i = 0; i < (w * h) / 90; i++) {
    ctx.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'
    ctx.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5)
  }
  if (edges) {
    // Scuffs: short pale marks hugging the edges, where the print's worn through to the card.
    const along = (x0: number, y0: number, dx: number, dy: number, length: number, count: number): void => {
      for (let i = 0; i < count; i++) {
        const t = random() * length
        const inset = Math.pow(random(), 3) * 7
        ctx.fillStyle = `rgba(236,228,214,${0.12 + random() * 0.3})`
        const size = 0.6 + random() * 1.8
        ctx.fillRect(x0 + dx * t + dy * inset, y0 + dy * t + dx * inset, dx ? size * 2 : size, dy ? size * 2 : size)
      }
    }
    along(0, 0, 1, 0, w, w / 16)
    along(0, h - 3, 1, 0, w, w / 16)
    along(0, 0, 0, 1, h, h / 16)
    along(w - 3, 0, 0, 1, h, h / 16)
    // The corners: rubbed pale.
    for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26 + random() * 14)
      g.addColorStop(0, 'rgba(236,228,214,0.4)')
      g.addColorStop(1, 'rgba(236,228,214,0)')
      ctx.fillStyle = g
      ctx.fillRect(cx - 40, cy - 40, 80, 80)
    }
  }
  ctx.restore()
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return [canvas, canvas.getContext('2d')!]
}

/** Light or dark text, whichever reads on `rgb`. */
const inkFor = ([r, g, b]: [number, number, number]): string => (0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#141414' : '#f4f1ea')

/** A cartridge game's cardboard box, `width` × `height` × `depth`, centred on the origin, the front facing +z. */
/** A cartridge box's longer side, in mm (for stickers' size): a console game's about 180, a handheld's smaller. */
const LONG_SIDE_MM: Record<string, number> = { gb: 125, gbc: 125, gba: 125, gamegear: 150, lynx: 150 }

export function makeCardboardBox(
  image: HTMLImageElement,
  platform: string,
  title: string,
  width: number,
  height: number,
  depth: number,
  logo: HTMLImageElement | null = null
): KeepCase {
  const random = seeded(title + platform)
  const textures: THREE.Texture[] = []
  const card = edgeColour(image)
  const cardCss = `rgb(${card.join(',')})`
  const ink = inkFor(card)
  const { display, body } = fonts()
  const H = 1024

  // The front: the cover, weathered.
  const [front, fctx] = sheet(H * (width / height), H)
  fctx.drawImage(image, 0, 0, front.width, front.height)
  weather(fctx, front.width, front.height, random)

  // The side (the right edge, and the left the same): card in the cover's edge colour, the system at the top, the title down it.
  const [side, sctx] = sheet(Math.max(64, H * (depth / height)), H)
  sctx.fillStyle = cardCss
  sctx.fillRect(0, 0, side.width, side.height)
  sctx.save()
  sctx.translate(side.width / 2, 0)
  sctx.rotate(Math.PI / 2)
  sctx.textBaseline = 'middle'
  sctx.fillStyle = ink
  const across = side.width
  let size = Math.round(across * 0.32)
  sctx.font = `${size}px ${display}`
  sctx.textAlign = 'left'
  let labelEnd: number
  if (logo) {
    // The logo, in the side's ink: no taller than half across, no longer than half the side (the title fits the rest).
    let tall = across * 0.5
    let long = (tall * logo.naturalWidth) / logo.naturalHeight
    if (long > H / 2) {
      tall *= H / 2 / long
      long = H / 2
    }
    // A fifth smaller (Henry), still starting at the top.
    tall *= 0.8
    long *= 0.8
    const [inked, ictx] = sheet(Math.ceil(long), Math.ceil(tall))
    ictx.drawImage(logo, 0, 0, inked.width, inked.height)
    ictx.globalCompositeOperation = 'source-in'
    ictx.fillStyle = ink
    ictx.fillRect(0, 0, inked.width, inked.height)
    sctx.drawImage(inked, 40, -tall / 2, long, tall)
    labelEnd = 40 + long + 50
  } else {
    const label = SYSTEMS[platform] ?? ''
    sctx.fillText(label, 40, 0)
    labelEnd = 40 + sctx.measureText(label).width + 50
  }
  size = Math.round(across * 0.4)
  sctx.font = `600 ${size}px ${body}`
  while (size > 12 && sctx.measureText(title).width > H - labelEnd - 40) sctx.font = `600 ${(size -= 2)}px ${body}`
  sctx.fillText(title, labelEnd, 0)
  sctx.restore()
  weather(sctx, side.width, side.height, random)

  // The top and bottom: the same card, a flap's seam across them.
  const [lid, lctx] = sheet(front.width, Math.max(64, H * (depth / height)))
  lctx.fillStyle = cardCss
  lctx.fillRect(0, 0, lid.width, lid.height)
  lctx.fillStyle = 'rgba(0,0,0,0.35)'
  lctx.fillRect(0, lid.height * 0.62, lid.width, 2)
  weather(lctx, lid.width, lid.height, random)

  // The back: the cover again, dark and soft, the title over it.
  const [back, bctx] = sheet(front.width, H)
  paintBack(bctx, image, title, 0, back.width, H)
  weather(bctx, back.width, back.height, random)

  const lit = (canvas: HTMLCanvasElement): THREE.MeshStandardMaterial => {
    const map = texture(canvas)
    textures.push(map)
    return new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0 })
  }
  const frontMap = texture(front)
  textures.push(frontMap)
  // The front unlit, so the cover keeps its own colours (as every box's does); the rest lit, so the box has form.
  const sides = lit(side)
  const lids = lit(lid)
  const materials: THREE.Material[] = [sides, sides, lids, lids, new THREE.MeshBasicMaterial({ map: frontMap }), lit(back)]
  const object = new THREE.Group()
  object.add(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials))
  const perMm = Math.max(width, height) / (LONG_SIDE_MM[platform] ?? 180)
  return { object, materials: [...new Set(materials)], textures, width, height, front: { x: 0, y: 0, width, height, z: depth / 2 + perMm * 0.3, perMm } }
}

/** A blank box's shape (width / height), as the system's real boxes: there's no cover to take it from. */
const BLANK_ASPECT: Record<string, number> = {
  nes: 0.71,
  snes: 1.39,
  n64: 1.38,
  gb: 0.94,
  gbc: 0.94,
  gba: 0.94,
  gamegear: 0.78,
  lynx: 0.8,
  atari7800: 0.72,
  jaguar: 0.72,
  atarijaguar: 0.72,
  tg16: 0.75
}
export const blankBoxAspect = (platform: string): number => BLANK_ASPECT[platform] ?? 0.72

let papers: Promise<string[]> | undefined
/**
 * A cartridge game with no cover's box front: plain black card (Henry 2026-12-12: his black texture, on his
 * box only: private/box-papers.json; one by the title, if there are more), cut to the box's shape. Null in anyone else's build.
 */
export async function blankPaper(title: string, aspect: number): Promise<HTMLImageElement | null> {
  papers ??= fetch(new URL('private/box-papers.json', document.baseURI).href)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .catch(() => [] as string[])
  const list = await papers
  if (!list.length) return null
  let hash = 0
  for (const c of title) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  const paper = new Image()
  paper.src = new URL(`private/${list[hash % list.length]}`, document.baseURI).href
  if (!(await paper.decode().then(() => true, () => false))) return null
  // The middle of the sheet, in the box's shape (not stretched: the fibres keep their grain).
  let h = paper.naturalHeight
  let w = h * aspect
  if (w > paper.naturalWidth) {
    w = paper.naturalWidth
    h = w / aspect
  }
  const [canvas, ctx] = sheet(Math.round(1024 * aspect), 1024)
  ctx.drawImage(paper, (paper.naturalWidth - w) / 2, (paper.naturalHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
  const out = new Image()
  out.src = canvas.toDataURL('image/jpeg', 0.9)
  return out.decode().then(
    () => out,
    () => null
  )
}
