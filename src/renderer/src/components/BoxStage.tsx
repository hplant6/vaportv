import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { markReleased, useGpuGeneration } from '../background/gpuRecovery'
import { pacer } from '../background/pace'

// List view's box (docs/list-view-plan.md, step 4): the selected game's box in 3D, floating on the
// right as the boxes do in ES-DE's Alpha theme: the cover on the front of a black board (Henry,
// 2026-12-11: not wrapped round it), seen almost straight on, the camera a little to the side and
// above so the edges just show (facing left, towards the list). The board's shape is the cover's own proportions (an SNES box
// wide, a DVD case tall), its thickness a little more for cartridge cartons than disc cases. It
// floats and sways a touch; a new game's board takes the old one's place at once, without turning
// (Henry: smooth above all, nothing spinning as you move). One canvas, drawn at most 30 times a second (less on battery), and not at all while
// the window's hidden or a game is in front.

/** How deep each console's box is, as a share of its height. Anything else: a medium box. */
const DEPTH: Record<string, number> = {
  // Disc cases: DVD-style keep cases and jewel cases.
  ps2: 0.24, ps3: 0.24, ps4: 0.24, xbox: 0.24, xbox360: 0.24, gamecube: 0.24, wii: 0.24, wiiu: 0.24,
  switch: 0.24, psx: 0.24, dreamcast: 0.24, saturn: 0.26, segacd: 0.26, psp: 0.28, psvita: 0.28, nds: 0.3, n3ds: 0.3,
  // Cardboard cartridge boxes, and Sega's plastic clamshells: a little thicker.
  nes: 0.4, snes: 0.4, n64: 0.4, gb: 0.48, gbc: 0.48, gba: 0.48, atari7800: 0.4, jaguar: 0.4, lynx: 0.44, tg16: 0.28,
  genesis: 0.32, mastersystem: 0.32, gamegear: 0.32, sega32x: 0.32, neogeo: 0.4, arcade: 0.36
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

interface Box {
  group: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  /** When it came in (ms). */
  since: number
}

/** A box for a cover: its size from the cover's proportions, its depth from the console. */
function makeBox(loaded: Loaded, platform: string): Box {
  const { image, aspect } = loaded
  // As big as the space allows: 1 high, or narrower for a wide box so it fits the width.
  const height = Math.min(1, 0.92 / aspect)
  const width = height * aspect
  const depth = height * (DEPTH[platform] ?? DEFAULT_DEPTH)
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
  const mesh = new THREE.Mesh(roundedCase(width, height, depth), materials)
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
  return { group, materials, textures, since: performance.now() }
}

/**
 * A game case's shape, rounded as a DVD or PS3 case is (Henry): a rounded rectangle extruded to the
 * depth, its edges softly bevelled. Its faces (group 0) carry the cover, stretched over the whole
 * face; its sides and bevel (group 1) are the black rim. Centred on the origin, the front facing +z.
 */
function roundedCase(width: number, height: number, depth: number): THREE.BufferGeometry {
  const bevel = Math.min(0.014, depth * 0.3)
  const w = width - 2 * bevel
  const h = height - 2 * bevel
  const r = Math.min(w, h) * 0.05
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
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6
  })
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

interface Props {
  /** The selected game's cover (its card's), or none. */
  cover?: string
  platform: string
  /** Put away (a list view panel's out): not drawn. */
  hidden?: boolean
}

/** The box, in its own canvas: restarted on a fresh one after the GPU resets (sleep). */
export function BoxStage(props: Props) {
  const generation = useGpuGeneration()
  return <BoxCanvas key={generation} {...props} />
}

function BoxCanvas({ cover, platform, hidden = false }: Props) {
  const hiddenRef = useRef(hidden)
  hiddenRef.current = hidden
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const show = useRef<(cover: string | undefined, platform: string) => void>(() => undefined)

  useEffect(() => {
    const canvas = canvasRef.current!
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(1)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, canvas.clientWidth / canvas.clientHeight, 0.1, 20)
    // A little to the right of and above the board, looking at it: the cover faces left (towards
    // the list), its right and top edges just show.
    camera.position.set(0.22, 0.3, 2.55)
    camera.lookAt(0, 0, 0)
    // One key light from the upper left, as the Studio set's; a soft fill.
    scene.add(new THREE.AmbientLight(0xffffff, 1.1))
    const key = new THREE.DirectionalLight(0xffffff, 1.9)
    key.position.set(2, 2.5, 2)
    scene.add(key)

    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const boxes: Box[] = []
    let wanted = ''
    let dirty = true

    show.current = (url, console) => {
      const id = `${url ?? ''}|${console}`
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
          boxes.push(next)
          scene.add(next.group)
        }
        dirty = true
      }
      if (!url) return swap(null)
      void loadCover(url).then((loaded) => {
        if (wanted !== id) return
        swap(loaded ? makeBox(loaded, console) : null)
      })
    }

    const due = pacer(30)
    let frame = 0
    let paused = document.hidden
    const draw = (now: number): void => {
      frame = requestAnimationFrame(draw)
      if (paused || hiddenRef.current || !due(now)) return
      const moving = !calm.matches
      let animating = false
      for (const box of [...boxes]) {
        const mesh = box.group.getObjectByName('box')!
        const shadow = box.group.getObjectByName('shadow')!
        // Floating: a slow bob and a gentle sway, the shadow under it growing as it sinks.
        const bob = moving ? Math.sin(now / 1300) * 0.018 : 0
        const sway = moving ? Math.sin(now / 2600) * 0.025 : 0
        mesh.position.y = bob
        mesh.rotation.set(TILT, YAW + sway, 0)
        shadow.scale.set(1 - bob * 4, 1, 1)
        if (moving) animating = true
      }
      if (!animating && !dirty) return
      dirty = false
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(draw)

    // Not while the window's hidden or a game is in front of it.
    const pause = (): void => {
      paused = true
    }
    const resume = (): void => {
      paused = document.hidden
      dirty = true
    }
    window.addEventListener('blur', pause)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
      for (const box of boxes) dispose(box)
      renderer.dispose()
      markReleased(canvas)
      renderer.forceContextLoss()
      show.current = () => undefined
    }
  }, [])

  useEffect(() => {
    show.current(cover, platform)
  }, [cover, platform])

  return <canvas ref={canvasRef} className={`list-box${hidden ? ' away' : ''}`} aria-hidden="true" />
}
