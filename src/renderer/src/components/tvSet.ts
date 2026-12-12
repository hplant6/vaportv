import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The television a game's clip plays on (Henry 2026-12-12): with Game art showing the clip, the stage pulls back
// to a TV with the case stood in front of it; poster only, the big case alone as before. A flat screen for the
// modern systems (a private model, flatscreenTV.blend exported without its maker's lettering, the screen mapped
// edge to edge); a CRT for the older ones to come.

/** The flat-screen's measurements, in its model's units (glTF, y up, the screen facing +z). */
const FLAT = {
  url: 'private/tv-flat.vtm',
  width: 1.227,
  bottom: -0.386,
  screen: { x: 0, y: (-0.3276 + 0.3467) / 2, w: 1.2118, h: 0.6743, z: 0.0247 }
}

export interface TvSet {
  object: THREE.Group
  /** The plane the picture's on, over the screen; `fit` sizes it to a picture's proportions. */
  picture: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  fit: (aspect: number) => void
  /** The model's width and the height of its feet below its origin, in its own units. */
  width: number
  bottom: number
}

let template: Promise<THREE.Group | null> | null = null

/** The flat-screen TV, loaded once (null if it isn't in this build). */
export function loadTv(): Promise<THREE.Group | null> {
  template ??= (async () => {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await loadModel(FLAT.url), '')
    return gltf.scene
  })().catch((err) => {
    console.warn('tv model:', err)
    return null
  })
  return template
}

/** A TV to put in a scene: the model, its screen glossy black, a picture plane just in front of the screen. */
export function makeTv(model: THREE.Group, envMap: THREE.Texture | null): TvSet {
  const object = new THREE.Group()
  const tv = model.clone(true)
  tv.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.MeshStandardMaterial
    if (material.name === 'Screen') mesh.material = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, metalness: 0, envMap, envMapIntensity: 0.4 })
    else if (envMap && material.isMeshStandardMaterial) {
      mesh.material = material.clone()
      ;(mesh.material as THREE.MeshStandardMaterial).envMap = envMap
      ;(mesh.material as THREE.MeshStandardMaterial).envMapIntensity = 0.5
    }
  })
  object.add(tv)
  const s = FLAT.screen
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000 }))
  picture.position.set(s.x, s.y, s.z + 0.002)
  object.add(picture)
  const fit = (aspect: number): void => {
    // Letterboxed or pillarboxed inside the screen, as a TV shows a picture not its own shape.
    const screen = s.w / s.h
    const w = aspect >= screen ? s.w : s.h * aspect
    const h = aspect >= screen ? s.w / aspect : s.h
    picture.scale.set(w, h, 1)
  }
  fit(16 / 9)
  return { object, picture, fit, width: FLAT.width, bottom: FLAT.bottom }
}
