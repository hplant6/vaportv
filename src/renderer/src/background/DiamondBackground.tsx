import { useEffect, useRef, useState } from 'react'
import type { DiamondColor } from '../../../shared/types'
import { stageHeight } from '../stage'
import { pacer } from './pace'
import { markReleased } from './gpuRecovery'
import { backdropScale } from '../performanceLook'

// Diamond (Henry, 2026-12-07): looking into Henry's square-cut diamond (diamond.blend, OneDrive
// "vaporTV assets/3D") as it slowly turns, traced live. The stone is convex, 21 flat faces, so
// each pixel's light can be followed exactly: in through the face it meets, bouncing between the
// inner faces (most bounces are total internal reflection, which is what makes a diamond
// sparkle) and out, in red, green and blue separately, each bent a little differently: the fire.
// Out of the stone, the light comes from that file's studio: a big softbox above and behind the
// camera, a point light below, a dark backdrop. The softbox's colour is the Colours setting.

const WIDTH = 1920
// The stage's height (taller than 1080 on a taller screen, e.g. a Steam Deck's).
const HEIGHT = stageHeight()

/** The size it's traced at, as a share of the stage's (see start). */
const RENDER_SCALE = 0.5

/** A quarter turn (which, for a square cut, looks the same as where it began) every this many seconds. */
const QUARTER_TURN = 20

/** The softbox's colour for each choice ([r, g, b]); Holographic's changes across it and over time. */
const LIGHTS: Record<DiamondColor, number[] | null> = {
  pistontv: [1.0, 0.62, 0.18],
  white: [1.0, 1.0, 1.0],
  ice: [0.55, 0.8, 1.0],
  violet: [0.62, 0.38, 1.0],
  holo: null
}

const VERTEX = /*glsl*/ `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`

// Units and directions are the .blend's, with the stone's centre at the origin.
const FRAGMENT = /*glsl*/ `#version 300 es
precision highp float;

uniform vec2 resolution;
uniform mat3 turn;      // the stone's turn (gem space to world)
uniform vec3 light;
uniform float holo;
uniform float time;
out vec4 color;

const int FACES = 21;
// Each face: its outward normal and how far it is from the centre.
const vec4 PLANES[FACES] = vec4[](
  vec4(0.84449, 0.00000, 0.53557, 1.14644),
  vec4(0.42232, 0.00000, 0.90645, 1.57912),
  vec4(-0.97670, -0.00000, -0.21460, 1.30396),
  vec4(0.82351, -0.41788, -0.38368, 1.05597),
  vec4(-0.72035, 0.60700, 0.33562, 1.30375),
  vec4(-0.72035, -0.60700, 0.33562, 1.30417),
  vec4(0.64597, -0.00000, -0.76336, 1.05576),
  vec4(0.82325, 0.41851, -0.38356, 1.05655),
  vec4(-0.90645, 0.00000, 0.42232, 0.91782),
  vec4(-0.46400, 0.00000, 0.88584, 1.30396),
  vec4(-0.00000, 1.00000, -0.00000, 1.57878),
  vec4(0.00000, -1.00000, 0.00000, 1.57947),
  vec4(-0.42232, -0.00000, -0.90645, 1.57912),
  vec4(0.48806, 0.84267, -0.22739, 1.14733),
  vec4(0.69619, 0.64040, -0.32436, 1.04488),
  vec4(0.13320, -0.00000, -0.99109, 1.14644),
  vec4(0.42675, -0.00000, -0.90437, 1.04377),
  vec4(0.48869, -0.84223, -0.22769, 1.14697),
  vec4(0.69671, -0.63971, -0.32461, 1.04425),
  vec4(0.99999, 0.00000, -0.00351, 1.05576),
  vec4(0.96693, 0.00000, 0.25504, 1.04377)
);
const vec3 CAM_POS = vec3(-4.5826, 0.0580, -0.1391);
const vec3 CAM_FWD = vec3(1.0000, -0.0000, 0.0000);
const vec3 CAM_UP = vec3(-0.0000, 0.0000, 1.0000);
const float HALF_WIDTH = 0.34043; // tan(half the camera's horizontal field of view)
const vec3 SOFTBOX = vec3(-1.791, 2.385, 2.664);
const vec3 POINT_LIGHT = vec3(-1.793, -0.172, -1.287);
const int BOUNCES = 8;

vec3 rainbow(float x) {
  return clamp(0.5 + 0.5 * cos(6.2831853 * (x + vec3(0.0, 0.33, 0.67))), 0.0, 1.0);
}

// The studio, seen in direction d (world space) from the stone.
vec3 studio(vec3 d) {
  // The backdrop: dark grey, a touch lighter below the horizon, where the light falls on it.
  vec3 col = vec3(0.035 + 0.03 * smoothstep(0.2, -0.6, d.z));
  // The softbox: a big soft-edged panel.
  vec3 c = normalize(SOFTBOX);
  float along = dot(d, c);
  if (along > 0.0) {
    vec3 u = normalize(cross(c, vec3(1.0, 0.0, 0.0)));
    vec3 v = cross(c, u);
    vec2 q = vec2(dot(d, u), dot(d, v)) / along;
    float panel = (1.0 - smoothstep(0.38, 0.5, abs(q.x))) * (1.0 - smoothstep(0.5, 0.64, abs(q.y)));
    vec3 tint = mix(light, mix(vec3(0.75, 0.45, 1.0), rainbow(q.x * 0.8 + q.y * 0.5 + time * 0.03), 0.75), holo);
    col += tint * panel * 4.0;
  }
  // The point light: a small hot spot.
  float spot = dot(d, normalize(POINT_LIGHT));
  col += vec3(1.0, 0.97, 0.92) * smoothstep(0.985, 0.998, spot) * 6.0;
  return col;
}

float fresnel(float cosi, float ior) {
  float f0 = (ior - 1.0) / (ior + 1.0);
  f0 *= f0;
  return f0 + (1.0 - f0) * pow(1.0 - clamp(cosi, 0.0, 1.0), 5.0);
}

// The light along ray (ro, rd), in gem space, for one colour bent by ior. Rotated back to the
// world (turn) whenever it looks out at the studio.
vec3 trace(vec3 ro, vec3 rd, float ior) {
  // Into the stone: the last face the ray crosses going in, before the first going out.
  float tIn = -1e9;
  float tOut = 1e9;
  vec3 nIn = vec3(0.0);
  for (int i = 0; i < FACES; i++) {
    vec3 n = PLANES[i].xyz;
    float den = dot(n, rd);
    float num = PLANES[i].w - dot(n, ro);
    if (abs(den) < 1e-6) {
      if (num < 0.0) return studio(turn * rd);
      continue;
    }
    float t = num / den;
    if (den < 0.0) {
      if (t > tIn) {
        tIn = t;
        nIn = n;
      }
    } else {
      tOut = min(tOut, t);
    }
  }
  if (tIn > tOut || tOut < 0.0) return studio(turn * rd);

  float f = fresnel(dot(-rd, nIn), ior);
  vec3 col = f * studio(turn * reflect(rd, nIn));
  vec3 p = ro + rd * tIn;
  vec3 d = refract(rd, nIn, 1.0 / ior);
  float carry = 1.0 - f;
  for (int b = 0; b < BOUNCES; b++) {
    // The face the light reaches next, from inside.
    float tExit = 1e9;
    vec3 nExit = vec3(0.0);
    for (int i = 0; i < FACES; i++) {
      vec3 n = PLANES[i].xyz;
      float den = dot(n, d);
      if (den <= 1e-6) continue;
      float t = (PLANES[i].w - dot(n, p)) / den;
      if (t > 1e-4 && t < tExit) {
        tExit = t;
        nExit = n;
      }
    }
    p += d * tExit;
    vec3 out_ = refract(d, -nExit, ior);
    if (dot(out_, out_) < 1e-6) {
      // Too steep to leave: all of it reflects back in.
      d = reflect(d, -nExit);
      continue;
    }
    float g = fresnel(dot(d, nExit), ior);
    col += carry * (1.0 - g) * studio(turn * out_);
    carry *= g;
    d = reflect(d, -nExit);
  }
  return col + carry * studio(turn * d) * 0.5;
}

void main() {
  // Covers the stage: a taller one (a Steam Deck's) sees more above and below.
  vec2 p = (gl_FragCoord.xy * 2.0 - resolution) / resolution.x;
  vec3 right = normalize(cross(CAM_FWD, CAM_UP));
  vec3 rd = normalize(CAM_FWD + (p.x * right + p.y * CAM_UP) * HALF_WIDTH);
  // Into the stone's own space: it turns, the camera and studio stay.
  mat3 back = transpose(turn);
  vec3 ro = back * CAM_POS;
  vec3 dir = back * rd;
  vec3 col = vec3(
    trace(ro, dir, 2.38).r,
    trace(ro, dir, 2.42).g,
    trace(ro, dir, 2.47).b
  );
  col = 1.0 - exp(-col * 1.1);
  color = vec4(col, 1.0);
}
`

/** The stone's axis (the .blend's), which it turns about. */
const AXIS = [-0.90645, 0.00000, 0.42232]

/** A turn of `angle` about AXIS, as a column-major mat3 (Rodrigues). */
function turnAbout(angle: number): Float32Array {
  const [x, y, z] = AXIS
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = 1 - c
  return new Float32Array([
    c + x * x * k, y * x * k + z * s, z * x * k - y * s,
    x * y * k - z * s, c + y * y * k, z * y * k + x * s,
    x * z * k + y * s, y * z * k - x * s, c + z * z * k
  ])
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`shader compile failed: ${gl.getShaderInfoLog(shader)}`)
  return shader
}

type Diamond = { stop: () => void; setColor: (color: DiamondColor) => void }

function start(canvas: HTMLCanvasElement, color: DiamondColor, onReady: () => void): Diamond {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 not supported')
  // Traced at half the stage's size and stretched to fill it: a quarter of the pixels (the
  // tracing is many times a simple shader's work per pixel), and it's broad facets behind the cards, so the
  // softening doesn't show. Smaller still at Light backdrop quality (Settings → Performance).
  const scale = RENDER_SCALE * backdropScale()
  canvas.width = Math.round(WIDTH * scale)
  canvas.height = Math.round(HEIGHT * scale)

  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
  gl.bindAttribLocation(program, 0, 'position')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`shader link failed: ${gl.getProgramInfoLog(program)}`)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.uniform2f(gl.getUniformLocation(program, 'resolution'), canvas.width, canvas.height)
  const uTurn = gl.getUniformLocation(program, 'turn')
  const uLight = gl.getUniformLocation(program, 'light')
  const uHolo = gl.getUniformLocation(program, 'holo')
  const uTime = gl.getUniformLocation(program, 'time')
  const setColor = (next: DiamondColor): void => {
    const rgb = LIGHTS[next]
    gl.uniform3fv(uLight, rgb ?? [1, 1, 1])
    gl.uniform1f(uHolo, rgb ? 0 : 1)
  }
  setColor(color)

  // Starts partway round, so the first frame isn't the same every time.
  let time = Math.random() * QUARTER_TURN * 4
  let last: number | null = null
  let shown = false
  let raf = 0
  const pace = pacer()
  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame)
    // Nothing to draw for while a game or app is in front; pick up where it left off.
    if (document.hidden) {
      last = null
      return
    }
    // On battery, fewer frames (the time since the last one still counts).
    if (!pace(now)) return
    time += last === null ? 0 : Math.min((now - last) / 1000, 0.1)
    last = now
    gl.uniformMatrix3fv(uTurn, false, turnAbout((time / QUARTER_TURN) * (Math.PI / 2)))
    gl.uniform1f(uTime, time)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!shown) {
      shown = true
      onReady()
    }
  }
  raf = requestAnimationFrame(frame)

  const stop = (): void => {
    cancelAnimationFrame(raf)
    markReleased(gl.canvas)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return { stop, setColor }
}

/** The diamond backdrop. Calls onUnavailable if WebGL2 can't run it. */
export function DiamondBackground({ color, onUnavailable }: { color: DiamondColor; onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const diamond = useRef<Diamond | null>(null)
  // The colour it starts with; changes after that go to the running one.
  const colour = useRef(color)
  colour.current = color
  // Hidden until its first frame is drawn, then faded in.
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      diamond.current = start(canvas.current!, colour.current, () => setReady(true))
    } catch (err) {
      console.error('steamtv: diamond backdrop unavailable:', err)
      onUnavailable()
    }
    return () => {
      diamond.current?.stop()
      diamond.current = null
    }
  }, [onUnavailable])

  useEffect(() => diamond.current?.setColor(color), [color])

  return <canvas className="stage-canvas" ref={canvas} style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.2s ease' }} />
}
