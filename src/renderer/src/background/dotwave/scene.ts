import * as THREE from 'three'
import { compileScene } from '../compileScene'
import { pacer } from '../pace'
import { markReleased } from '../gpuRecovery'
import { backdropScale } from '../../performanceLook'
import { stageHeight } from '../../stage'
import type { DotWaveColor, DotWaveSpeed } from '../../../../shared/types'

// Dot Wave (Henry, 2026-12-06): a field of dots stretching away to a dark horizon, rolling in
// slow swells. Simple by design, after a simulated cloth proved too heavy: every dot is placed
// on the GPU from a few summed waves, so there's nothing to work out per frame but the time.
// Seen from low over the field; the dots on the crests and the slopes facing us are brighter,
// and they fade into the black with distance.

const WIDTH = 1920
const HEIGHT = stageHeight()

/** The dots' colours (Settings → Backdrop), and how bright the crests get above them. */
const COLOURS: Record<DotWaveColor, number> = { grey: 0xb4bac6, orange: 0xee960d, cyan: 0x29c6ff, violet: 0x8a5cff }
const CREST = 1.2
/** How bright the dots are overall (1: full): kept low, so they sit quietly behind everything. */
const BRIGHTNESS = 0.3
/** How fast the swells roll, for each speed (1: the waves' own speeds below). */
const SPEEDS: Record<DotWaveSpeed, number> = { still: 0, slow: 0.22, gentle: 0.5, lively: 1.0 }
/** Dots across and deep, and the field's size. */
const NX = 240
const NZ = 140
const FIELD_W = 44
const FIELD_D = 30

// The swells: [direction (radians), frequency, height, speed, phase].
const WAVES: [number, number, number, number, number][] = [
  [0.3, 0.22, 1.1, 0.5, 0.0],
  [-0.5, 0.35, 0.55, 0.7, 1.7],
  [1.3, 0.16, 0.7, 0.35, 2.9],
  [0.9, 0.6, 0.12, 1.1, 0.4]
]

const VERTEX = /*glsl*/ `
uniform float uTime;
uniform float uSize;
varying float vLight;
float height(vec2 p) {
  float h = 0.0;
  ${WAVES.map(
    ([a, f, h, s, ph]) =>
      `h += ${h.toFixed(3)} * sin(dot(p, vec2(${Math.cos(a).toFixed(4)}, ${Math.sin(a).toFixed(4)})) * ${f.toFixed(3)} - uTime * ${s.toFixed(3)} + ${ph.toFixed(3)});`
  ).join('\n  ')}
  return h;
}
void main() {
  vec2 p = position.xz;
  float h = height(p);
  // The slope toward us (+z): a slope facing the camera catches the light.
  float facing = (height(p + vec2(0.0, 0.25)) - height(p - vec2(0.0, 0.25))) / 0.5;
  vec4 view = modelViewMatrix * vec4(p.x, h, p.y, 1.0);
  gl_Position = projectionMatrix * view;
  float depth = -view.z;
  gl_PointSize = uSize / depth;
  float crest = smoothstep(-0.6, 1.4, h);
  float near = 1.0 - smoothstep(${(FIELD_D * 0.7).toFixed(1)}, ${(FIELD_D * 1.05).toFixed(1)}, depth);
  vLight = (0.45 + 0.75 * crest + 0.6 * clamp(facing, 0.0, 1.0)) * near * smoothstep(1.5, 4.0, depth);
}
`

const FRAGMENT = /*glsl*/ `
uniform vec3 uColour;
uniform float uCrest;
varying float vLight;
void main() {
  // A round, soft-edged dot.
  float r = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.32, 0.5, r);
  if (a <= 0.0) discard;
  vec3 c = uColour * vLight * mix(1.0, uCrest, smoothstep(0.9, 1.4, vLight));
  gl_FragColor = vec4(c * a, a);
}
`

export type DotWave = { stop: () => void; set: (color: DotWaveColor, speed: DotWaveSpeed) => void }

/** Starts the dot wave on `canvas`; onReady once its first frame is drawn. Its colour and speed can change as it runs. */
export function startDotWave(canvas: HTMLCanvasElement, color: DotWaveColor, speed: DotWaveSpeed, onReady: () => void, onError: (err: unknown) => void): DotWave {
  let rate = SPEEDS[speed]
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  // 720p at Light backdrop quality (Settings → Performance).
  const scale = backdropScale()
  renderer.setPixelRatio(scale)
  renderer.setSize(WIDTH, HEIGHT, false)
  renderer.setClearColor(0x000000)

  const scene = new THREE.Scene()
  // Low over the field, looking out to its horizon a third of the way down the screen.
  const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 0.1, 100)
  camera.position.set(0, 3.2, FIELD_D / 2 - 1)
  camera.lookAt(0, -0.6, -4)

  const points = new Float32Array(NX * NZ * 3)
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++) {
      const k = (j * NX + i) * 3
      points[k] = (i / (NX - 1) - 0.5) * FIELD_W
      points[k + 2] = (j / (NZ - 1) - 0.5) * FIELD_D
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  const time = { value: 0 }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: time,
      // A dot's size at one unit away, in pixels at this resolution.
      uSize: { value: 50 * scale * (HEIGHT / 1080) },
      uColour: { value: new THREE.Color(COLOURS[color]).multiplyScalar(BRIGHTNESS) },
      uCrest: { value: CREST }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
  const field = new THREE.Points(geometry, material)
  field.frustumCulled = false
  scene.add(field)

  let ready = false
  let stopped = false
  compileScene(renderer, scene, camera, () => stopped)
    .then(() => {
      if (!stopped) ready = true
    })
    .catch(onError)

  let shown = false
  let drawn = false
  let last: number | null = null
  let raf = 0
  const pace = pacer()
  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame)
    // Nothing to draw for while a game or app is in front; pick up where it left off.
    if (document.hidden || !ready) {
      last = null
      return
    }
    // On battery, fewer frames (the time since the last one still counts).
    if (!pace(now)) return
    time.value += last === null ? 0 : Math.min((now - last) / 1000, 0.1) * rate
    last = now
    // Still, and already drawn: nothing has changed, so nothing to draw.
    if (rate === 0 && drawn) return
    drawn = true
    renderer.render(scene, camera)
    if (!shown) {
      shown = true
      onReady()
    }
  }
  raf = requestAnimationFrame(frame)

  const colour = material.uniforms.uColour.value as THREE.Color
  const set = (next: DotWaveColor, nextSpeed: DotWaveSpeed): void => {
    colour.set(COLOURS[next]).multiplyScalar(BRIGHTNESS)
    rate = SPEEDS[nextSpeed]
    // Still: one more frame, in the new colour, then nothing to redraw.
    drawn = false
  }
  const stop = (): void => {
    stopped = true
    cancelAnimationFrame(raf)
    geometry.dispose()
    material.dispose()
    renderer.dispose()
    markReleased(renderer.domElement)
    renderer.forceContextLoss()
  }
  return { stop, set }
}
