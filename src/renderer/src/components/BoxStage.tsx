import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { markReleased, useGpuGeneration } from '../background/gpuRecovery'
import { pacer } from '../background/pace'

// List view's box (docs/list-view-plan.md, step 4): the selected game's box in 3D, floating on the
// right as the boxes do in ES-DE's Alpha theme: the cover on the front of a black board (Henry,
// 2026-12-11: not wrapped round it), seen almost straight on, the camera a little to the side and
// above so the edges just show (facing left, towards the list). The board's shape is the cover's own proportions (an SNES box
// wide, a DVD case tall), its thickness a little more for cartridge cartons than disc cases. It
// floats and sways a touch; a new game's board fades in turning to its place. One canvas, drawn at most 30 times a second (less on battery), and not at all while
// the window's hidden or a game is in front.

/** How deep each console's box is, as a share of its height. Anything else: a medium box. */
const DEPTH: Record<string, number> = {
  // Disc cases: DVD-style keep cases and jewel cases.
  ps2: 0.12, ps3: 0.12, ps4: 0.12, xbox: 0.12, xbox360: 0.12, gamecube: 0.12, wii: 0.12, wiiu: 0.12,
  switch: 0.12, psx: 0.12, dreamcast: 0.12, saturn: 0.13, segacd: 0.13, psp: 0.14, psvita: 0.14, nds: 0.15, n3ds: 0.15,
  // Cardboard cartridge boxes, and Sega's plastic clamshells: a little thicker.
  nes: 0.2, snes: 0.2, n64: 0.2, gb: 0.24, gbc: 0.24, gba: 0.24, atari7800: 0.2, jaguar: 0.2, lynx: 0.22, tg16: 0.14,
  genesis: 0.16, mastersystem: 0.16, gamegear: 0.16, sega32x: 0.16, neogeo: 0.2, arcade: 0.18
}
const DEFAULT_DEPTH = 0.16

/** Almost straight on, as Alpha's, but facing left, towards the list (Henry): the right edge shows. */
const YAW = -0.2
const TILT = 0.03
/** A new board turns in from this much further round, over this long. */
const TURN_IN = 0.35
const ENTER_MS = 650
const LEAVE_MS = 260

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
      image.onload = () => resolve({ image, aspect: image.naturalWidth / Math.max(1, image.naturalHeight) })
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
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.75)')
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

interface Box {
  group: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  /** When it came in, or started to leave (ms). */
  since: number
  leaving: boolean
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
  // The board: black, lit, so its edges catch the light a little. Faces: +x, -x, +y, -y, +z (the
  // cover, unlit so it keeps its own colours), -z.
  const board = (): THREE.Material => new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5, metalness: 0, transparent: true })
  const materials: THREE.Material[] = [board(), board(), board(), board(), new THREE.MeshBasicMaterial({ map: front, transparent: true }), board()]
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials)
  const shadowMap = shadowTexture()
  textures.push(shadowMap)
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  materials.push(shadowMaterial)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.25, 0.16), shadowMaterial)
  shadow.position.set(0, -height / 2 - 0.1, -0.2)
  shadow.name = 'shadow'
  const group = new THREE.Group()
  group.add(shadow, mesh)
  mesh.name = 'box'
  return { group, materials, textures, since: performance.now(), leaving: false }
}

function dispose(box: Box): void {
  for (const m of box.materials) m.dispose()
  for (const t of box.textures) t.dispose()
  box.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
}

const easeOut = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

interface Props {
  /** The selected game's cover (its card's), or none. */
  cover?: string
  platform: string
}

/** The box, in its own canvas: restarted on a fresh one after the GPU resets (sleep). */
export function BoxStage(props: Props) {
  const generation = useGpuGeneration()
  return <BoxCanvas key={generation} {...props} />
}

function BoxCanvas({ cover, platform }: Props) {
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
      for (const box of boxes) if (!box.leaving) Object.assign(box, { leaving: true, since: performance.now() })
      dirty = true
      if (!url) return
      void loadCover(url).then((loaded) => {
        if (!loaded || wanted !== id) return
        const box = makeBox(loaded, console)
        boxes.push(box)
        scene.add(box.group)
        dirty = true
      })
    }

    const due = pacer(30)
    let frame = 0
    let paused = document.hidden
    const draw = (now: number): void => {
      frame = requestAnimationFrame(draw)
      if (paused || !due(now)) return
      const moving = !calm.matches
      let animating = false
      for (const box of [...boxes]) {
        const age = now - box.since
        const mesh = box.group.getObjectByName('box')!
        const shadow = box.group.getObjectByName('shadow')!
        if (box.leaving) {
          const opacity = 1 - age / LEAVE_MS
          if (opacity <= 0) {
            scene.remove(box.group)
            dispose(box)
            boxes.splice(boxes.indexOf(box), 1)
            continue
          }
          for (const m of box.materials) m.opacity = opacity
          animating = true
          continue
        }
        const enter = moving ? easeOut(age / ENTER_MS) : 1
        if (enter < 1) animating = true
        for (const m of box.materials) m.opacity = enter
        // Floating: a slow bob and a gentle sway, the shadow under it growing as it sinks.
        const bob = moving ? Math.sin(now / 1300) * 0.018 : 0
        const sway = moving ? Math.sin(now / 2600) * 0.025 : 0
        mesh.position.y = bob
        mesh.rotation.set(TILT, YAW + sway + (1 - enter) * TURN_IN, 0)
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

  return <canvas ref={canvasRef} className="list-box" aria-hidden="true" />
}
