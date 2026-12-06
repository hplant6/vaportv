import * as THREE from 'three'
import { compileScene } from '../compileScene'
import { pacer } from '../pace'
import { markReleased } from '../gpuRecovery'
import { backdropScale } from '../../performanceLook'
import { stageHeight } from '../../stage'
import type { HexFieldColor } from '../../../../shared/types'

// Hex Field (Henry, 2026-12-06): a floor of hexagonal columns, packed close, rising and falling
// in slow waves, the raised tops lit bright and the low ones deep blue, warming to pink on one
// side. One column drawn a few thousand times (instancing); each one's height comes from a few
// waves worked out on the GPU from its place and the time, so nothing is worked out per frame
// but the time.

const WIDTH = 1920
const HEIGHT = stageHeight()

/** The colours (Settings → Backdrop): [low columns, raised ones, the warm side]. */
const PALETTES: Record<HexFieldColor, [number, number, number]> = {
  // The theme's (tokens.css): its accent orange on the warm brown of its panels, and the gold it
  // lights up in on hover for the warm side.
  vaportv: [0x24160c, 0xee960d, 0xf1cb4d],
  ocean: [0x06214f, 0x2fb6ff, 0xc0245e],
  violet: [0x1a0a3d, 0xa77bff, 0x2f6dff],
  emerald: [0x032a1e, 0x3fe0a0, 0x1f8fb0],
  graphite: [0x16181c, 0xb4bac6, 0x5a5f6a]
}

/** How fast the waves move (1: the speeds below). */
const SPEED = 0.45
/** A column's radius (centre to corner), the gap between them, and how tall each is. */
const RADIUS = 0.22
const GAP = 0.035
const TALL = 4
/** The field's size: wider and deeper than the view, so its edges never show. */
const FIELD_W = 40
const FIELD_D = 34

const VERTEX = /*glsl*/ `
attribute vec2 aCell;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vRise;
varying float vTop;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rise(vec2 p) {
  float t = uTime;
  // Each column a little off its neighbours, drifting slowly, so the sides show.
  float jitter = 0.18 * sin(hash(p) * 6.2831 + t * (0.6 + hash(p + 3.1)));
  float h = jitter + 0.85 * sin(dot(p, vec2(0.80, 0.60)) * 0.34 - t * 0.8);
  h += 0.55 * sin(dot(p, vec2(-0.45, 0.89)) * 0.52 + t * 0.6 + 1.3);
  // A ripple spreading from a point that wanders slowly round the field.
  vec2 c = vec2(sin(t * 0.13) * 6.0, cos(t * 0.11) * 4.0 - 2.0);
  h += 0.45 * sin(length(p - c) * 0.95 - t * 1.5);
  return h;
}
void main() {
  float h = rise(aCell);
  vec3 p = position + vec3(aCell.x, h, aCell.y);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal = normal;
  vRise = h;
  vTop = step(0.5, normal.y);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const FRAGMENT = /*glsl*/ `
uniform vec3 uLow;
uniform vec3 uHigh;
uniform vec3 uWarm;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vRise;
varying float vTop;
void main() {
  vec3 n = normalize(vNormal);
  vec3 light = normalize(vec3(-0.45, 1.0, 0.55));
  float diffuse = max(dot(n, light), 0.0);
  float raised = smoothstep(-1.0, 1.6, vRise);
  vec3 base = mix(uLow, uHigh, raised * raised);
  // Warming toward pink on the right, where the columns are low.
  base = mix(base, uWarm, smoothstep(3.0, 13.0, vWorld.x) * (1.0 - raised) * 0.75);
  // Tops lit and a little glowing as they rise; the sides fall off into shadow down the column.
  vec3 top = base * (0.55 + 0.75 * diffuse) * (0.6 + 0.9 * raised);
  float down = clamp((vWorld.y - vRise) / 1.6 + 1.0, 0.0, 1.0);
  vec3 side = base * (0.12 + 0.45 * diffuse) * down;
  vec3 c = mix(side, top, vTop);
  // Fading into the dark with distance.
  float far = smoothstep(-5.0, -17.0, vWorld.z);
  c *= 1.0 - far;
  gl_FragColor = vec4(c, 1.0);
}
`

export type HexField = { stop: () => void; setColor: (color: HexFieldColor) => void }

/** Starts the hex field on `canvas`; onReady once its first frame is drawn. Its colours can change as it runs. */
export function startHexField(canvas: HTMLCanvasElement, color: HexFieldColor, onReady: () => void, onError: (err: unknown) => void): HexField {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  // 720p at Light backdrop quality (Settings → Performance).
  renderer.setPixelRatio(backdropScale())
  renderer.setSize(WIDTH, HEIGHT, false)
  renderer.setClearColor(0x000000)

  const scene = new THREE.Scene()
  // Looking down across the field at an angle.
  const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.1, 100)
  camera.position.set(0, 5.2, 7.5)
  camera.lookAt(0, 0, -2)

  // One column: a hexagonal prism, its top at 0, flat-shaded so each face catches the light.
  const prism = new THREE.CylinderGeometry(RADIUS - GAP, RADIUS - GAP, TALL, 6, 1, false)
  prism.translate(0, -TALL / 2, 0)
  const column = prism.toNonIndexed()
  prism.dispose()
  column.computeVertexNormals()

  // The columns' places: a hex grid, every other row shifted half a column.
  const across = Math.sqrt(3) * RADIUS
  const deep = 1.5 * RADIUS
  const cols = Math.ceil(FIELD_W / across)
  const rows = Math.ceil(FIELD_D / deep)
  const cells = new Float32Array(cols * rows * 2)
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const k = (r * cols + q) * 2
      cells[k] = (q - cols / 2) * across + (r % 2 ? across / 2 : 0)
      cells[k + 1] = (r - rows / 2) * deep - 3
    }
  }
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = column.index
  geometry.setAttribute('position', column.getAttribute('position'))
  geometry.setAttribute('normal', column.getAttribute('normal'))
  geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2))
  geometry.instanceCount = cols * rows

  const time = { value: 0 }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: time,
      uLow: { value: new THREE.Color(PALETTES[color][0]) },
      uHigh: { value: new THREE.Color(PALETTES[color][1]) },
      uWarm: { value: new THREE.Color(PALETTES[color][2]) }
    }
  })
  const field = new THREE.Mesh(geometry, material)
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
    time.value += last === null ? 0 : Math.min((now - last) / 1000, 0.1) * SPEED
    last = now
    renderer.render(scene, camera)
    if (!shown) {
      shown = true
      onReady()
    }
  }
  raf = requestAnimationFrame(frame)

  const setColor = (next: HexFieldColor): void => {
    const [low, high, warm] = PALETTES[next]
    ;(material.uniforms.uLow.value as THREE.Color).set(low)
    ;(material.uniforms.uHigh.value as THREE.Color).set(high)
    ;(material.uniforms.uWarm.value as THREE.Color).set(warm)
  }
  const stop = (): void => {
    stopped = true
    cancelAnimationFrame(raf)
    geometry.dispose()
    column.dispose()
    material.dispose()
    renderer.dispose()
    markReleased(renderer.domElement)
    renderer.forceContextLoss()
  }
  return { stop, setColor }
}
