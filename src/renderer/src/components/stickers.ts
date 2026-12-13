import * as THREE from 'three'
import type { KeepCase } from './keepCase'
import { seeded } from './cardboardBox'

// Stickers on a blank case (Henry 2026-12-13, his stickers: private/stickers, game\stickers): every blank case gets
// some, chosen from its title (the same game, the same stickers): either a badge with a price sticker under it, near
// one of the front's four corners, or one no-box sticker near the middle, turned a little. Drawn together onto one
// clear sheet laid on the front's outside (on the plastic, where a case has a clear sleeve or lid, as real ones are).
// Their sizes are real ones, in mm, so a price sticker is as big on a Game Boy box as on a VHS sleeve.

type Kind = 'badge' | 'price' | 'no-box'

interface Sticker {
  kind: Kind
  image: HTMLImageElement
  /** Its width on the case, in mm. */
  mm: number
}

/** Each kind's width in mm (Henry: to adjust once he's seen them); a long one (a label, a strip) wider. */
function widthMm(kind: Kind, aspect: number): number {
  if (kind === 'badge') return aspect > 1.8 ? 35 : 22
  if (kind === 'price') return aspect > 1.6 ? 30 : 26
  // Henry: 30% smaller than the 60 first tried.
  return 42
}

let stickers: Promise<Sticker[]> | null = null
function loadStickers(): Promise<Sticker[]> {
  stickers ??= fetch(new URL('private/stickers.json', document.baseURI).href)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .catch(() => [] as string[])
    .then(async (list) => {
      const loaded = await Promise.all(
        list.map(async (path): Promise<Sticker | null> => {
          const name = path.slice(path.lastIndexOf('/') + 1)
          const kind: Kind | null = name.startsWith('badge') ? 'badge' : name.startsWith('price') ? 'price' : name.startsWith('no-box') ? 'no-box' : null
          if (!kind) return null
          const image = new Image()
          image.src = new URL(`private/${path}`, document.baseURI).href
          if (!(await image.decode().then(() => true, () => false))) return null
          return { kind, image, mm: widthMm(kind, image.naturalWidth / image.naturalHeight) }
        })
      )
      return loaded.filter((s): s is Sticker => !!s)
    })
  return stickers
}

interface Placed {
  sticker: Sticker
  /** Its middle, in mm from the front's top left; its turn, in radians. */
  x: number
  y: number
  turn: number
}

/** The stickers for `title` on a front `w` × `h` mm. */
function layout(all: Sticker[], title: string, w: number, h: number, noBoxes: boolean): Placed[] {
  const random = seeded(`stickers:${title}`)
  const pick = (kind: Kind): Sticker | null => {
    const of = all.filter((s) => s.kind === kind)
    return of.length ? of[Math.floor(random() * of.length)] : null
  }
  const size = (s: Sticker): [number, number] => {
    const sw = Math.min(s.mm, w * 0.8)
    return [sw, (sw * s.image.naturalHeight) / s.image.naturalWidth]
  }
  const tilt = (degrees: number): number => ((random() * 2 - 1) * degrees * Math.PI) / 180
  const badge = pick('badge')
  const price = pick('price')
  const noBox = noBoxes ? pick('no-box') : null
  if ((random() < 0.5 || !noBox) && badge && price) {
    // A badge with a price under it, in a corner: a few mm in from the edges, their middles on one line, each a little askew.
    const [bw, bh] = size(badge)
    const [pw, ph] = size(price)
    const gap = 2 + random() * 2
    const column = Math.max(bw, pw)
    const inset = 5 + random() * 5
    const corner = Math.floor(random() * 4)
    const left = corner % 2 === 0
    const top = corner < 2
    const cx = left ? inset + column / 2 : w - inset - column / 2
    const stack = bh + gap + ph
    const y0 = top ? inset + random() * 4 : h - inset - random() * 4 - stack
    const jitter = (): number => (random() * 2 - 1) * 1.5
    return [
      { sticker: badge, x: cx + jitter(), y: y0 + bh / 2, turn: tilt(4) },
      { sticker: price, x: cx + jitter(), y: y0 + bh + gap + ph / 2, turn: tilt(4) }
    ]
  }
  if (!noBox) return []
  // One no-box sticker near the middle, turned a little, kept on the front.
  const [nw, nh] = size(noBox)
  const turn = tilt(8)
  const reachX = (Math.abs(Math.cos(turn)) * nw + Math.abs(Math.sin(turn)) * nh) / 2
  const reachY = (Math.abs(Math.sin(turn)) * nw + Math.abs(Math.cos(turn)) * nh) / 2
  const clamp = (v: number, reach: number, max: number): number => Math.min(max - reach - 3, Math.max(reach + 3, v))
  return [{ sticker: noBox, x: clamp(w * (0.35 + random() * 0.3), reachX, w), y: clamp(h * (0.35 + random() * 0.3), reachY, h), turn }]
}

/**
 * `made` with its stickers on its front (as it is where this build hasn't Henry's stickers, or the case says nowhere
 * for them). A blank case's can be a no-box sticker; a game's own cover only ever gets a badge and its price (Henry
 * 2026-12-13: "turn them on, except for the no box variants").
 */
export async function withStickers(made: KeepCase, title: string, noBoxes = true): Promise<KeepCase> {
  const front = made.front
  if (!front) return made
  const all = await loadStickers()
  if (!all.length) return made
  const w = front.width / front.perMm
  const h = front.height / front.perMm
  const placed = layout(all, title, w, h, noBoxes)
  if (!placed.length) return made
  // The sheet: the front's shape, 1536 px on its longer side.
  const px = 1536 / Math.max(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * px)
  canvas.height = Math.round(h * px)
  const ctx = canvas.getContext('2d')!
  for (const { sticker, x, y, turn } of placed) {
    const sw = Math.min(sticker.mm, w * 0.8) * px
    const sh = (sw * sticker.image.naturalHeight) / sticker.image.naturalWidth
    ctx.save()
    ctx.translate(x * px, y * px)
    ctx.rotate(turn)
    // A faint shadow under it, so it reads as stuck on.
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 0.8 * px
    ctx.shadowOffsetX = 0.25 * px
    ctx.shadowOffsetY = 0.35 * px
    ctx.drawImage(sticker.image, -sw / 2, -sh / 2, sw, sh)
    ctx.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  // Unlit, as the covers are, so they keep their own colours; over the clear plastic.
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(front.width, front.height), material)
  sheet.position.set(front.x, front.y, front.z)
  sheet.renderOrder = 5
  made.object.add(sheet)
  return { ...made, materials: [...made.materials, material], textures: [...made.textures, map] }
}
