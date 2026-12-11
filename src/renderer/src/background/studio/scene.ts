import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { compileScene } from '../compileScene'
import { loadConsole } from '../product/scene'
import { pacer } from '../pace'
import { markReleased } from '../gpuRecovery'
import { stageHeight } from '../../stage'
import type { ConsoleBackdropQuality } from '../../../../shared/types'
import type { Product } from '../products'

// The Console Studio screensaver (one console at a time) and the Studio backdrop (the arcade stick, still, lower right; StudioBackdrop.tsx): models in the website's amber studio, as the
// site's sections show them (vaportv-site scenes3d.js, SetView). The studio is a Blender render of
// the empty set (an AI-generated scene, its product taken out) projected back onto the set's own
// floor and wall from the render's camera: from there it looks exactly like the render, and as the
// camera moves the floor and wall move as real ones would. The console is lit by the set's own
// lights (carried in the .glb's Mark), with the main light's soft shadow on the floor and the
// floor's colour bounced up under it. It never moves: the camera comes down from above onto it,
// aimed at the same spot all the way, and the room moves round it.
//
// public/studio/set-b.{webp,glb} are the site's img/scene/set/set-b (made by its tools/bake-set.py).

const SET = 'studio/set-b'
const WIDTH = 1920
const HEIGHT = stageHeight()

/** How far above its resting place the camera starts (view heights at the mark: the site's INTRO_RISE). */
const RISE = 0.45
/** How long the camera takes to come down to rest, from when the console starts to show. */
export const DESCENT_MS = 11_000
/** The models' exposure in a Standard-look set (the site's MODEL_EXPOSURE_STANDARD). */
const EXPOSURE_STANDARD = 0.72

/**
 * How each console stands on the mark: `width`, its larger footprint as a share of the view's
 * height at the mark (the site's consoles are 0.29–0.39 standing three together; one alone, a
 * little bigger); no taller than `height` of it; turned `turn` radians (the side it shows,
 * alternating, when unset); `fix` its materials for this light (the site's own fixes).
 */
interface Pose {
  width?: number
  height?: number
  turn?: number
  fix?: (material: THREE.MeshStandardMaterial) => void
}
const WIDTH_SHARE = 0.42
const HEIGHT_SHARE = 0.6
const TURN = 0.42
export const POSES: Partial<Record<string, Pose>> = {
  // The site's pile of tapes (its Video section): wider, as it lies flat.
  media: { width: 0.62, turn: 0.5 },
  // Henry's turntable: the dust cover (Material.018) is clear plastic in Blender but loads solid
  // and hides the record, so smoked and see-through, as in the left bar (products.ts).
  music: {
    fix: (m) => {
      if (m.name === 'Material.018') {
        m.transparent = true
        m.opacity = 0.18
        m.depthWrite = false
        m.color.setRGB(0.55, 0.6, 0.6)
      }
    }
  },
  xbox: {
    fix: (m) => {
      if (m.name === 'Alpha.028') m.color.setScalar(0.009)
      if (m.name === 'Material.013') m.normalMap = null
      if (m.name.startsWith('Silver')) m.color.setScalar(0.15)
      m.roughness = Math.max(m.roughness, 0.3)
    }
  },
  ps3: {
    fix: (m) => {
      if (m.name === 'ps_icon') m.color.setScalar(0.8)
    }
  }
}

/** The set, as loaded: its picture and its .glb (room surfaces, camera, Mark). Fetched once. */
let setFiles: Promise<[THREE.Group, THREE.PerspectiveCamera | undefined, THREE.Texture]> | null = null
function loadSet(): Promise<[THREE.Group, THREE.PerspectiveCamera | undefined, THREE.Texture]> {
  setFiles ??= Promise.all([
    new GLTFLoader().loadAsync(new URL(`${SET}.glb`, document.baseURI).href),
    new THREE.TextureLoader().loadAsync(new URL(`${SET}.webp`, document.baseURI).href)
  ]).then(([gltf, picture]) => [gltf.scene, gltf.cameras[0] as THREE.PerspectiveCamera | undefined, picture])
  setFiles.catch(() => (setFiles = null))
  return setFiles
}

/** The set's picture projected onto whatever it's on from the camera it was rendered with: unlit, its look already in it. */
function projectedMaterial(map: THREE.Texture, projection: THREE.Matrix4): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, projection: { value: projection } },
    vertexShader: `
      uniform mat4 projection;
      varying vec4 vFrom;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vFrom = projection * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec4 vFrom;
      void main() {
        vec2 uv = clamp(vFrom.xy / vFrom.w * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(texture2D(map, uv).rgb, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
    toneMapped: false
  })
}

/** No transmission, sheen, clearcoat or iridescence: slow to draw and wrong in this light (the site's lighten). */
function lighten(material: THREE.Material): void {
  const m = material as THREE.MeshPhysicalMaterial
  if (!m.isMeshPhysicalMaterial) return
  m.transmission = 0
  m.thickness = 0
  m.sheen = 0
  m.clearcoat = 0
  m.iridescence = 0
}

/**
 * Where the model stands. 'mark': on the set's mark, centred, the camera coming down onto it (the
 * screensaver). Otherwise a still: the camera at rest, the model on the floor where the screen point
 * `at` (0 … 1 across, 0 … 1 down) falls, turned `turn`: its longest side no more than `width` of the
 * view's height, and, with `bulk`, sized by its bulk instead (the cube root of its box's volume, as that
 * share), so a long flat PS2 comes out as big as a GameCube rather than half its size.
 */
export type Placement = 'mark' | { at: [number, number]; width: number; bulk?: number; turn: number; follow?: () => ScrollWay }

/** The way you're scrolling on each axis, -1, 0 (still) or 1 (down, or right): studio/scrollMotion.ts. */
export interface ScrollWay {
  x: number
  y: number
}

/**
 * A still that follows scrolling (`follow`): while you scroll down the camera goes down this far (a
 * share of the screensaver's rise), aimed the same; up, up; and back when you stop.
 */
const FOLLOW_DROP = 0.25
/** Scrolling sideways, the camera and where it looks move along together this far (of the view's height at the mark). */
const FOLLOW_SIDE = 0.08
/** Each move, there or back, takes about this long (to within 5%), easing in and out. */
const FOLLOW_MS = 1250
/** A critically damped spring's time constant for that: it covers 95% of a move in about 2.37 of them. */
const SPRING_S = FOLLOW_MS / 1000 / 2.37

/**
 * One axis of the camera's move, as a critically damped spring: it gathers speed from rest,
 * settles onto where it's going without overshooting, and turning back mid-way (you stopped
 * scrolling) carries its speed through the turn instead of stopping dead.
 */
interface Move {
  value: number
  speed: number
}

/** Steps `move` towards `want` by `dt` seconds: true while it's still on its way. */
function step(move: Move, want: number, dt: number): boolean {
  const omega = 2 / SPRING_S
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const off = move.value - want
  const temp = (move.speed + omega * off) * dt
  move.speed = (move.speed - omega * temp) * decay
  move.value = want + (off + temp) * decay
  return Math.abs(move.value - want) > 0.001 || Math.abs(move.speed) > 0.001
}

const QUALITY: Record<ConsoleBackdropQuality, { pixels: number | 'native'; shadow: number; fps: number }> = {
  high: { pixels: 'native', shadow: 2048, fps: 60 },
  medium: { pixels: 1, shadow: 1024, fps: 60 },
  low: { pixels: 0.75, shadow: 512, fps: 30 }
}

/**
 * Starts the studio with `product` on its mark, on `canvas`; onReady once its first frame is
 * drawn. `shownAt()`: when it began to show (performance.now()), null while it loads out of
 * sight: the camera waits up above until then. `side` the way it turns when its pose doesn't say.
 * Returns a stop function.
 */
export function startStudio(
  canvas: HTMLCanvasElement,
  product: Product,
  tab: string,
  quality: ConsoleBackdropQuality,
  shownAt: () => number | null,
  side: 1 | -1,
  placement: Placement,
  onReady: () => void,
  onError: (err: unknown) => void
): () => void {
  const level = QUALITY[quality] ?? QUALITY.medium
  const native = (window.innerWidth * window.devicePixelRatio) / WIDTH
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(level.pixels === 'native' ? native : Math.min(level.pixels, native))
  renderer.setSize(WIDTH, HEIGHT, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.VSMShadowMap
  // Only the camera ever moves: the shadow's drawn once, with the first frame.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  RectAreaLightUniformsLib.init()

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x000000)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  pmrem.dispose()
  room.dispose()
  scene.environmentIntensity = 0.45
  const camera = new THREE.PerspectiveCamera(30, WIDTH / HEIGHT, 0.01, 100)

  const still = placement !== 'mark'
  const spot = new THREE.Vector3()
  /** Where the model stands: the mark, or (a still) the floor under its screen point. */
  const stand = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const lookAt = new THREE.Vector3()
  let viewH = 1
  let ready = false
  let stopped = false
  let picture: THREE.Texture | null = null
  /** The room's meshes: their geometry is the kept set's, left alone when this stops. */
  const shared = new Set<THREE.Object3D>()

  const build = async (): Promise<void> => {
    // No model (product.model ''): the empty studio, the room alone (list view's, Henry 2026-12-11).
    const [[root, setCamera, plate], model] = await Promise.all([loadSet(), product.model ? loadConsole(product) : Promise.resolve(null)])
    if (stopped) return
    picture = plate
    plate.colorSpace = THREE.SRGBColorSpace
    plate.anisotropy = 8
    // A copy of the room for this scene (its geometry shared with the kept set, so never disposed here).
    root.updateMatrixWorld(true)
    const set = root.clone()
    set.traverse((o) => shared.add(o))

    // The set's camera is the viewpoint at rest; its Mark is where the console stands.
    const mark = root.getObjectByName('Mark')
    mark?.getWorldPosition(spot)
    const fov = setCamera?.fov ?? 19
    camera.fov = fov
    if (setCamera) {
      setCamera.getWorldPosition(eye)
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(setCamera.getWorldQuaternion(new THREE.Quaternion()))
      lookAt.copy(eye).addScaledVector(ahead, eye.distanceTo(spot))
    }
    const dist = eye.distanceTo(spot)
    viewH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(fov / 2))
    camera.near = dist * 0.01
    camera.far = dist * 60
    camera.updateProjectionMatrix()

    stand.copy(spot)
    if (placement !== 'mark') {
      aim(0)
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(placement.at[0] * 2 - 1, 1 - placement.at[1] * 2), camera)
      ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -spot.y), stand)
    }

    // The picture on the room's surfaces, from the camera it was rendered with (plus its margins).
    const margin: [number, number] = (mark?.userData?.plate_margin as [number, number]) ?? [0.32, 0.22]
    const img = plate.image as HTMLImageElement
    const plateAspect = img.width / img.height
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    const projector = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf * (1 + 2 * margin[1]))), plateAspect, dist * 0.01, dist * 100)
    projector.position.copy(eye)
    projector.lookAt(lookAt)
    projector.updateMatrixWorld()
    const projection = new THREE.Matrix4().multiplyMatrices(projector.projectionMatrix, projector.matrixWorldInverse)
    const backdrop = projectedMaterial(plate, projection)
    set.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.material = backdrop
        m.renderOrder = -1
        m.frustumCulled = false
      }
    })
    scene.add(set)
    // Behind the room, a card far back for anything beyond its walls.
    const facing = projector.getWorldDirection(new THREE.Vector3())
    const far = facing.dot(new THREE.Vector3().subVectors(spot, eye)) * 8
    const h = 2 * far * tanHalf * (1 + 2 * margin[1]) * 1.6
    const backstop = new THREE.Mesh(new THREE.PlaneGeometry(h * plateAspect, h), backdrop)
    backstop.position.copy(eye).addScaledVector(facing, far)
    backstop.quaternion.copy(projector.quaternion)
    backstop.renderOrder = -2
    scene.add(backstop)

    // The floor's colour just in front of the mark, from the picture: bounced up onto the console's underside.
    const frame = new THREE.PerspectiveCamera(fov, plateAspect * (1 + 2 * margin[1]) / (1 + 2 * margin[0]))
    frame.position.copy(eye)
    frame.lookAt(lookAt)
    frame.updateMatrixWorld()
    const at = spot.clone().project(frame)
    const u = ((at.x + 1) / 2 + margin[0]) / (1 + 2 * margin[0])
    const vDown = ((1 - at.y) / 2 + margin[1]) / (1 + 2 * margin[1])
    const sample = document.createElement('canvas')
    sample.width = 9
    sample.height = 5
    const g = sample.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, u * img.width - img.width * 0.06, vDown * img.height + img.height * 0.01, img.width * 0.12, img.height * 0.04, 0, 0, 9, 5)
    const px = g.getImageData(0, 0, 9, 5).data
    const sum = [0, 0, 0]
    for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k]
    const bounce = new THREE.Color().setRGB(sum[0] / (px.length / 4) / 255, sum[1] / (px.length / 4) / 255, sum[2] / (px.length / 4) / 255, THREE.SRGBColorSpace)

    // The set's own lights, as Blender evaluates them (the site's SetView.light).
    const data = (mark?.userData ?? {}) as { lights?: string; world?: string; look?: string; exposure?: number }
    const parse = <T>(v: unknown): T | null => {
      try {
        return (typeof v === 'string' ? JSON.parse(v) : v) as T
      } catch {
        return null
      }
    }
    type Light = { type: string; energy: number; color: [number, number, number]; pos: [number, number, number]; dir: [number, number, number]; width?: number; height?: number; area?: number; angle?: number; blend?: number }
    const lights = parse<Light[]>(data.lights) ?? []
    const v = (a: [number, number, number]): THREE.Vector3 => new THREE.Vector3(...a)
    let main: { weight: number; from: THREE.Vector3 } | null = null
    for (const l of lights) {
      const colour = new THREE.Color().setRGB(...l.color, THREE.LinearSRGBColorSpace)
      const pos = v(l.pos)
      const towards = pos.clone().add(v(l.dir))
      let light: THREE.Light
      if (l.type === 'AREA') {
        const area = new THREE.RectAreaLight(colour, l.energy / (Math.PI * (l.area ?? 1)), l.width ?? 0.1, l.height ?? 0.1)
        area.position.copy(pos)
        area.lookAt(towards)
        light = area
      } else if (l.type === 'SUN') {
        const sun = new THREE.DirectionalLight(colour, l.energy)
        sun.position.copy(spot).addScaledVector(v(l.dir), -dist)
        sun.target.position.copy(spot)
        scene.add(sun.target)
        light = sun
      } else if (l.type === 'SPOT') {
        const s = new THREE.SpotLight(colour, l.energy / (4 * Math.PI), 0, (l.angle ?? 1) / 2, l.blend ?? 0.15, 2)
        s.position.copy(pos)
        s.target.position.copy(towards)
        scene.add(s.target)
        light = s
      } else {
        light = new THREE.PointLight(colour, l.energy / (4 * Math.PI), 0, 2)
        light.position.copy(pos)
      }
      scene.add(light)
      const weight = l.type === 'SUN' ? Infinity : l.energy
      if (!main || weight > main.weight) main = { weight, from: l.type === 'SUN' ? spot.clone().addScaledVector(v(l.dir), -1) : pos }
    }
    const world = parse<{ color: [number, number, number]; strength: number }>(data.world)
    if (world) scene.add(new THREE.AmbientLight(new THREE.Color().setRGB(...world.color, THREE.LinearSRGBColorSpace), Math.PI * world.strength))
    scene.environmentIntensity = world ? Math.max(0.04, world.strength * 0.3) : 0.04
    const filmic = /filmic|agx/i.test(data.look ?? '')
    renderer.toneMapping = filmic ? THREE.AgXToneMapping : THREE.LinearToneMapping
    renderer.toneMappingExposure = 2 ** (data.exposure ?? 0) * (filmic ? 1 : EXPOSURE_STANDARD) * (product.exposure ?? 1)
    scene.add(new THREE.HemisphereLight(0x000000, bounce, Math.PI * 0.5))

    // The main light's shadow, on a floor that shows only shadow.
    if (main) {
      const caster = new THREE.DirectionalLight(0xffffff, 0)
      const dir = stand.clone().sub(main.from).normalize()
      caster.position.copy(stand).addScaledVector(dir, -viewH * 4)
      caster.target.position.copy(stand)
      caster.castShadow = true
      caster.shadow.mapSize.set(level.shadow, level.shadow)
      const r = viewH * 1.4
      Object.assign(caster.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: viewH * 0.5, far: viewH * 10 })
      caster.shadow.radius = 4
      caster.shadow.blurSamples = 16
      caster.shadow.bias = -0.0005
      scene.add(caster, caster.target)
      const floor = new THREE.Mesh(new THREE.CircleGeometry(viewH * 1.3, 48), new THREE.ShadowMaterial({ opacity: 0.7, transparent: true, depthWrite: false }))
      floor.rotation.x = -Math.PI / 2
      floor.position.copy(stand).y += viewH * 0.001
      floor.receiveShadow = true
      scene.add(floor)
    }

    // The console: fitted to its share of the view, its base centred on the mark, turned to show a side.
    const pose = POSES[tab] ?? {}
    if (model) {
      model.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.castShadow = true
        for (const material of [m.material].flat()) {
          lighten(material)
          pose.fix?.(material as THREE.MeshStandardMaterial)
        }
      })
      const box = new THREE.Box3().setFromObject(model)
      const size = box.getSize(new THREE.Vector3())
      // A still's model: by its bulk if given, no longer than its share and no taller than half of it (so it stays in the corner).
      const share = placement === 'mark' ? (pose.width ?? WIDTH_SHARE) : placement.width
      const tallest = placement === 'mark' ? (pose.height ?? HEIGHT_SHARE) : placement.width * 0.5
      const bulk = placement !== 'mark' && placement.bulk ? (placement.bulk * viewH) / Math.cbrt(size.x * size.y * size.z) : Infinity
      const s = Math.min(bulk, (share * viewH) / (placement === 'mark' ? Math.max(size.x, size.z) : Math.max(size.x, size.y, size.z)), (tallest * viewH) / size.y)
      model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
      const holder = new THREE.Group()
      holder.add(model)
      holder.scale.setScalar(s)
      holder.rotation.y = placement === 'mark' ? (pose.turn ?? TURN * side) : placement.turn
      holder.position.copy(stand)
      scene.add(holder)
    }

    aim(still ? 0 : 1)
    await compileScene(renderer, scene, camera, () => stopped)
    if (!stopped) ready = true
  }

  /** The camera `above` (0 … 1) of the way up its rise, aimed as at rest, the mark panned to the middle of the frame. */
  // A still keeps its resting view's pan: moving sideways, the room then slides past as it would.
  const at = new THREE.Vector3()
  const target = new THREE.Vector3()
  const right = new THREE.Vector3()
  let restPan: number | null = null
  const aim = (above: number, across = 0): void => {
    camera.position.copy(eye)
    camera.position.y += above * RISE * viewH
    target.copy(lookAt)
    if (across) {
      right.subVectors(lookAt, eye).cross(camera.up).setY(0).normalize()
      camera.position.addScaledVector(right, across * viewH)
      target.addScaledVector(right, across * viewH)
    }
    camera.lookAt(target)
    camera.clearViewOffset()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    let pan = restPan
    if (pan === null) {
      pan = (at.copy(spot).project(camera).x * WIDTH) / 2
      if (still) restPan = pan
    }
    camera.setViewOffset(WIDTH, HEIGHT, pan, 0, WIDTH, HEIGHT)
  }

  build().catch(onError)

  let shown = false
  let raf = 0
  const pace = pacer(level.fps)
  // A still that follows scrolling is drawn only while its camera is moving; one that doesn't, once.
  const follow = placement === 'mark' ? undefined : placement.follow
  const down: Move = { value: 0, speed: 0 }
  const across: Move = { value: 0, speed: 0 }
  let settled = false
  let last = 0
  const frame = (now: number): void => {
    if (still && shown && !follow) return
    raf = requestAnimationFrame(frame)
    if (document.hidden || !ready || !pace(now)) return
    if (still && follow) {
      const way = follow()
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      const vertical = step(down, way.y, dt)
      const sideways = step(across, way.x, dt)
      const moving = vertical || sideways
      if (shown && settled && !moving) return
      settled = !moving
      aim(-FOLLOW_DROP * down.value, FOLLOW_SIDE * across.value)
    } else if (!still) {
      const from = shownAt()
      // Eased out, gently: moving from the moment it shows, settling onto its resting view.
      const t = from === null ? 0 : Math.min(1, (now - from) / DESCENT_MS)
      aim((1 - t) ** 2)
    }
    renderer.render(scene, camera)
    if (!shown) {
      shown = true
      onReady()
    }
  }
  raf = requestAnimationFrame(frame)

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (!shared.has(m)) m.geometry.dispose()
      for (const mat of [m.material].flat()) {
        for (const value of Object.values(mat)) if (value instanceof THREE.Texture && value !== picture) value.dispose()
        mat.dispose()
      }
    })
    scene.environment?.dispose()
    renderer.dispose()
    // Let go of on purpose: not the GPU resetting (gpuRecovery).
    markReleased(renderer.domElement)
    renderer.forceContextLoss()
  }
}
