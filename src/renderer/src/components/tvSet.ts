import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The television a game's clip plays on (Henry 2026-12-12): with Game art showing the clip, the stage pulls back
// to a TV with the case stood in front of it; poster only, the big case alone as before. One set per era (Henry):
// the 80s' systems on a Hitachi CRT, the 90s' on a Sony PVM monitor, the 2000s' on a flat screen. Private models,
// each exported with its screen mapped edge to edge.

export type TvKind = 'flat' | 'crt80' | 'crt90' | 'cabinet'

interface Spec {
  url: string
  /** The model's width, and its feet's height (the floor), in its own units (glTF: y up, the screen facing +z). */
  width: number
  bottom: number
  /** The screen's middle, size and front. */
  screen: { x: number; y: number; w: number; h: number; z: number }
  /** 'plane': the picture on a flat plane over the screen, letterboxed (a flat panel). 'surface': on the screen's
   *  own (curved) glass, filling it (a CRT, 4:3 as its games are). */
  picture: 'plane' | 'surface'
  /** Its body's brightness under the stage's light (1: as modelled). */
  tone?: number
  /** The screen's material, where it isn't 'Screen' or 'CRT Screen'. */
  screenMaterial?: string
  /** Materials left out (a glass pane over the screen: ours is drawn instead). */
  hide?: string[]
  /** Where its middle stands, in its own units, when that isn't the origin: [x, z], moved there. */
  origin?: [number, number]
}

const SPECS: Record<TvKind, Spec> = {
  flat: {
    url: 'private/tv-flat.vtm',
    width: 1.227,
    bottom: -0.386,
    screen: { x: 0, y: (-0.3276 + 0.3467) / 2, w: 1.2118, h: 0.6743, z: 0.0247 },
    picture: 'plane',
    // As the CRTs: toned down to sit in the stage's light (Henry).
    tone: 0.5
  },
  crt80: {
    url: 'private/tv-crt80.vtm',
    width: 1,
    bottom: 0,
    screen: { x: -0.0033, y: 0.6873, w: 0.6892, h: 0.5132, z: 0.595 },
    picture: 'surface',
    // Its cream plastic glared under the stage's key light (Henry).
    tone: 0.5
  },
  crt90: {
    url: 'private/tv-crt90.vtm',
    width: 0.3474,
    bottom: 0,
    screen: { x: 0, y: 0.1945, w: 0.272, h: 0.2042, z: 0.2096 },
    picture: 'surface',
    // As the Hitachi: too bright under the stage's key light (Henry).
    tone: 0.5
  },
  cabinet: {
    // The arcade boards' clips on the Arcade tab's own cabinet (Henry): the Taito Egret 29 (background/products.ts),
    // its screen mapped edge to edge by the model; it stands off the origin as exported.
    url: 'private/arcade.vtm',
    width: 0.097,
    bottom: -0.0136,
    screen: { x: 0, y: 0.114, w: 0.068, h: 0.049, z: 0.02 },
    picture: 'surface',
    screenMaterial: 'Egret29_Screen.001',
    hide: ['Egret29_Glass.001'],
    origin: [0.8512, 3.2802],
    tone: 0.7
  }
}

/** Which TV a system's clip plays on (none: no TV scene; the handhelds keep their board). */
const ERA: Record<string, TvKind> = {
  // The 80s.
  nes: 'crt80', mastersystem: 'crt80', atari2600: 'crt80', atari5200: 'crt80', atari7800: 'crt80', tg16: 'crt80',
  genesis: 'crt80', megadrive: 'crt80', megadrivejp: 'crt80',
  // The 90s.
  snes: 'crt90', neogeo: 'crt90', segacd: 'crt90', sega32x: 'crt90', jaguar: 'crt90', atarijaguar: 'crt90',
  saturn: 'crt90', psx: 'crt90', n64: 'crt90', dreamcast: 'crt90',
  // The Arcade tab's games (each carries its board; MAME's are 'arcade'): on the arcade cabinet (Henry).
  arcade: 'cabinet', cps: 'cabinet', model2: 'cabinet', model3: 'cabinet', naomi: 'cabinet', naomi2: 'cabinet',
  atomiswave: 'cabinet',
  // The 2000s on.
  ps2: 'flat', gamecube: 'flat', xbox: 'flat', wii: 'flat', ps3: 'flat', ps4: 'flat', ps5: 'flat', xbox360: 'flat',
  xboxone: 'flat', wiiu: 'flat', switch: 'flat', steam: 'flat'
}

export function tvFor(platform: string): TvKind | null {
  return ERA[platform] ?? null
}

export interface TvSet {
  kind: TvKind
  object: THREE.Group
  /** What the picture's drawn on: a plane over the screen, or the screen itself. */
  picture: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  /** Sized to a picture's proportions (a plane only; a CRT's fills its glass). */
  fit: (aspect: number) => void
  width: number
  bottom: number
  /** What to dispose with it (its own materials and the plane; the model's geometry is shared). */
  dispose: () => void
}

/** A CRT's glare, in the picture's UVs (v up): a soft bright spot high on the left, a faint diagonal sweep. */
function glareTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const spot = ctx.createRadialGradient(size * 0.24, size * 0.2, 0, size * 0.24, size * 0.2, size * 0.42)
  spot.addColorStop(0, 'rgba(255,255,255,0.32)')
  spot.addColorStop(0.35, 'rgba(255,255,255,0.1)')
  spot.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, size, size)
  const sweep = ctx.createLinearGradient(0, 0, size, size)
  sweep.addColorStop(0.28, 'rgba(255,255,255,0)')
  sweep.addColorStop(0.38, 'rgba(255,255,255,0.07)')
  sweep.addColorStop(0.46, 'rgba(255,255,255,0)')
  ctx.fillStyle = sweep
  ctx.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const templates = new Map<TvKind, Promise<THREE.Group | null>>()

/** A TV model, loaded once (null if it isn't in this build). */
export function loadTv(kind: TvKind): Promise<THREE.Group | null> {
  if (!templates.has(kind))
    templates.set(
      kind,
      (async () => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await loadModel(SPECS[kind].url), '')).scene)().catch(
        (err) => {
          console.warn(`tv model ${kind}:`, err)
          return null
        }
      )
    )
  return templates.get(kind)!
}

/** A TV to put in a scene: the model, the room's reflections on it, and its picture. */
export function makeTv(kind: TvKind, model: THREE.Group, envMap: THREE.Texture | null): TvSet {
  const spec = SPECS[kind]
  const object = new THREE.Group()
  const tv = model.clone(true)
  const own: THREE.Material[] = []
  const ownGeometry: THREE.BufferGeometry[] = []
  const ownTextures: THREE.Texture[] = []
  let surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null
  tv.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.MeshStandardMaterial
    if (spec.hide?.includes(material.name)) {
      mesh.visible = false
      return
    }
    if (spec.screenMaterial ? material.name === spec.screenMaterial : /^(Screen|CRT Screen)$/.test(material.name)) {
      if (spec.picture === 'surface') {
        const basic = new THREE.MeshBasicMaterial({ color: 0x000000 })
        mesh.material = basic
        // Its UVs are glTF's (v down); a clip's texture is the other way up (flipY): flipped on a copy.
        const geometry = mesh.geometry.clone()
        const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
        const flipped = new Float32Array(uv.count * 2)
        for (let i = 0; i < uv.count; i++) {
          flipped[i * 2] = uv.getX(i)
          flipped[i * 2 + 1] = 1 - uv.getY(i)
        }
        geometry.setAttribute('uv', new THREE.BufferAttribute(flipped, 2))
        mesh.geometry = geometry
        ownGeometry.push(geometry)
        // The glass's gloss over the picture (Henry): the room's reflection and the key light's highlight, added on
        // (black otherwise), so the picture shows through as it is; offset so it never fights the picture's depth.
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0x000000,
          roughness: 0.06,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          envMap,
          envMapIntensity: 3,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
        const gloss = new THREE.Mesh(geometry, glass)
        gloss.renderOrder = 1
        mesh.add(gloss)
        own.push(glass)
        // And the glare a curved tube's glass always has: a soft highlight high on the left, a faint sweep across.
        const glareMap = glareTexture()
        const glareMaterial = new THREE.MeshBasicMaterial({
          map: glareMap,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4
        })
        const glare = new THREE.Mesh(geometry, glareMaterial)
        glare.renderOrder = 2
        mesh.add(glare)
        own.push(glareMaterial)
        ownTextures.push(glareMap)
        surface = mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
        own.push(basic)
      } else {
        mesh.material = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, metalness: 0, envMap, envMapIntensity: 0.4 })
        own.push(mesh.material)
      }
    } else if (material.isMeshStandardMaterial && (envMap || spec.tone)) {
      const lit = material.clone()
      lit.envMap = envMap
      lit.envMapIntensity = 0.5 * (spec.tone ?? 1)
      if (spec.tone) lit.color.multiplyScalar(spec.tone)
      mesh.material = lit
      own.push(lit)
    }
  })
  if (spec.origin) tv.position.set(-spec.origin[0], 0, -spec.origin[1])
  object.add(tv)
  const s = spec.screen
  let picture = surface as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null
  let plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null
  if (!picture) {
    plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000 }))
    plane.position.set(s.x, s.y, s.z + 0.002)
    object.add(plane)
    picture = plane
  }
  const fit = (aspect: number): void => {
    if (!plane) return
    // Letterboxed or pillarboxed inside the screen, as a TV shows a picture not its own shape.
    const screen = s.w / s.h
    plane.scale.set(aspect >= screen ? s.w : s.h * aspect, aspect >= screen ? s.w / aspect : s.h, 1)
  }
  fit(16 / 9)
  const dispose = (): void => {
    for (const m of own) m.dispose()
    for (const g of ownGeometry) g.dispose()
    for (const t of ownTextures) t.dispose()
    if (plane) {
      plane.geometry.dispose()
      plane.material.dispose()
    }
  }
  return { kind, object, picture, fit, width: spec.width, bottom: spec.bottom, dispose }
}
