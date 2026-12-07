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

/**
 * The dots' colours (Settings → Backdrop): three stops across the screen, left to right, slowly
 * sliding. Grey and orange (the theme's own) are one colour all over; the others are neon
 * gradients.
 */
const COLOURS: Record<DotWaveColor, [number, number, number]> = {
  grey: [0xb4bac6, 0xb4bac6, 0xb4bac6],
  orange: [0xee960d, 0xee960d, 0xee960d],
  cyan: [0x00f0ff, 0x2b6bff, 0xff2bd6],
  violet: [0x8a2bff, 0xff2bb4, 0x2bd9ff]
}
const CREST = 1.2
/** How much brighter the neon gradients are than grey and orange. */
const NEON = 1.6
/** How bright the dots are overall (1: full): kept low, so they sit quietly behind everything. */
const BRIGHTNESS = 0.3
/** How fast the swells roll, for each speed (1: the waves' own speeds below). */
const SPEEDS: Record<DotWaveSpeed, number> = { still: 0, slow: 0.22, gentle: 0.5, lively: 1.0 }
/**
 * The depth of field: a band in focus across the middle of the screen (SHARP: how far either side
 * of the focus, in dioptres, stays sharp); nearer and farther, the dots grow into soft discs, up to
 * BLUR_MAX times their size, over BLUR more. They dim a little as they spread, not as much as the
 * light really would, so the blurred ones still show.
 */
const SHARP = 0.15
const BLUR = 0.65
const BLUR_MAX = 4.0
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
uniform float uFocus;
varying float vLight;
varying float vBlur;
varying float vAcross;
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
  // Out of focus by how far it is from the focus, in dioptres (1/distance), as a lens is.
  float blur = clamp((abs(1.0 / depth - 1.0 / uFocus) * uFocus - ${SHARP.toFixed(3)}) / ${BLUR.toFixed(3)}, 0.0, 1.0);
  float grow = mix(1.0, ${BLUR_MAX.toFixed(1)}, blur);
  gl_PointSize = uSize / depth * grow;
  vBlur = blur;
  vAcross = gl_Position.x / gl_Position.w * 0.5 + 0.5;
  float crest = smoothstep(-0.6, 1.4, h);
  float near = 1.0 - smoothstep(${(FIELD_D * 0.7).toFixed(1)}, ${(FIELD_D * 1.05).toFixed(1)}, depth);
  vLight = (0.45 + 0.75 * crest + 0.6 * clamp(facing, 0.0, 1.0)) * near * smoothstep(1.5, 4.0, depth) / sqrt(grow);
}
`

const FRAGMENT = /*glsl*/ `
uniform vec3 uColourA;
uniform vec3 uColourB;
uniform vec3 uColourC;
uniform float uCrest;
uniform float uSlide;
varying float vLight;
varying float vBlur;
varying float vAcross;
void main() {
  // A round dot: crisp-edged in focus, a soft disc out of it.
  float r = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(mix(0.32, 0.12, vBlur), 0.5, r);
  if (a <= 0.0) discard;
  // Its colour from where it is across the screen, the gradient slowly sliding (and back).
  float x = fract(vAcross * 0.8 + uSlide);
  x = 1.0 - abs(1.0 - 2.0 * x);
  vec3 colour = x < 0.5 ? mix(uColourA, uColourB, x * 2.0) : mix(uColourB, uColourC, x * 2.0 - 1.0);
  vec3 c = colour * vLight * mix(1.0, uCrest, smoothstep(0.9, 1.4, vLight));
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
      uColourA: { value: new THREE.Color() },
      uColourB: { value: new THREE.Color() },
      uColourC: { value: new THREE.Color() },
      uCrest: { value: CREST },
      uSlide: { value: 0 },
      // In focus: the distance to the field under the middle of the screen (where the camera looks).
      uFocus: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
  material.uniforms.uFocus.value = camera.position.distanceTo(new THREE.Vector3(0, -0.6, -4))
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
    material.uniforms.uSlide.value = time.value * 0.01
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

  const stops = [material.uniforms.uColourA.value, material.uniforms.uColourB.value, material.uniforms.uColourC.value] as THREE.Color[]
  // The neon ones a little brighter: their blues and pinks look darker than grey or orange.
  const paint = (next: DotWaveColor): void =>
    COLOURS[next].forEach((hex, i) => stops[i].set(hex).multiplyScalar(BRIGHTNESS * (next === 'cyan' || next === 'violet' ? NEON : 1)))
  paint(color)
  const set = (next: DotWaveColor, nextSpeed: DotWaveSpeed): void => {
    paint(next)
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
