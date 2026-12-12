import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The television a game's clip plays on (Henry 2026-12-12): with Game art showing the clip, the stage pulls back
// to a TV with the case stood in front of it; poster only, the big case alone as before. One set per era (Henry):
// the 80s' systems on a Hitachi CRT, the 90s' on a Sony PVM monitor, the 2000s' on a flat screen. Private models,
// each exported with its screen mapped edge to edge.

export type TvKind = 'flat' | 'crt80' | 'crt90'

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
}

const SPECS: Record<TvKind, Spec> = {
  flat: {
    url: 'private/tv-flat.vtm',
    width: 1.227,
    bottom: -0.386,
    screen: { x: 0, y: (-0.3276 + 0.3467) / 2, w: 1.2118, h: 0.6743, z: 0.0247 },
    picture: 'plane'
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
  }
}

/** Which TV a system's clip plays on (none: no TV scene; the handhelds keep their board). */
const ERA: Record<string, TvKind> = {
  // The 80s.
  nes: 'crt80', mastersystem: 'crt80', atari2600: 'crt80', atari5200: 'crt80', atari7800: 'crt80', tg16: 'crt80',
  genesis: 'crt80', megadrive: 'crt80', megadrivejp: 'crt80',
  // The 90s.
  snes: 'crt90', neogeo: 'crt90', segacd: 'crt90', sega32x: 'crt90', jaguar: 'crt90', atarijaguar: 'crt90',
  saturn: 'crt90', psx: 'crt90', n64: 'crt90', dreamcast: 'crt90', arcade: 'crt90',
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
  let surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null
  tv.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.MeshStandardMaterial
    if (/^(Screen|CRT Screen)$/.test(material.name)) {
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
    if (plane) {
      plane.geometry.dispose()
      plane.material.dispose()
    }
  }
  return { kind, object, picture, fit, width: spec.width, bottom: spec.bottom, dispose }
}
