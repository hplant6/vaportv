import { useEffect, useRef, useState } from 'react'
import { stageHeight } from '../stage'
import { pacer } from './pace'
import { markReleased } from './gpuRecovery'

// Prism (Henry, 2026-12-06): light through a prism on black. A beam sweeps up from the bottom
// edge, its white-hot core fanning out into a spectrum toward the left, with a soft haze around
// it and a faint second beam across the top corner; it slowly bends, and the fan breathes.
// One full-screen fragment shader: each beam is a few wavelengths, each a soft line offset from
// the core, so where they overlap they add up to white and where they spread they're colours.

const WIDTH = 1920
// The stage's height (taller than 1080 on a taller screen, e.g. a Steam Deck's).
const HEIGHT = stageHeight()

/** How fast the beams bend and the fan breathes. */
const SPEED = 0.35

const VERTEX = /*glsl*/ `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAGMENT = /*glsl*/ `#version 300 es
precision highp float;

uniform vec2 resolution;
uniform float time;
out vec4 color;

const int WAVELENGTHS = 14;

// A wavelength's colour, 0 red .. 1 violet: red, orange, yellow, green, cyan, blue, violet.
vec3 spectrum(float w) {
  return vec3(
    smoothstep(0.55, 0.0, w) + 0.5 * smoothstep(0.8, 1.0, w),
    smoothstep(0.0, 0.35, w) * smoothstep(0.8, 0.4, w),
    smoothstep(0.45, 0.75, w)
  );
}

float grain(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// One beam: the curve y = centre(x), its fan (how far apart the wavelengths are) and its
// width at x; the light at p.
vec3 beam(vec2 p, float y, float slope, float fan, float width, float strength) {
  // The distance across the beam (not straight down), so it's as wide where it's steep.
  float d = (p.y - y) / sqrt(1.0 + slope * slope);
  vec3 light = vec3(0.0);
  // All the wavelengths together: what the light is divided by, so where they overlap it's white.
  vec3 all = vec3(0.0);
  for (int i = 0; i < WAVELENGTHS; i++) {
    float w = float(i) / float(WAVELENGTHS - 1);
    float off = (w - 0.5) * fan;
    float k = (d - off) / width;
    vec3 c = spectrum(w);
    light += c * exp(-k * k);
    all += c;
  }
  light *= strength / all * 2.2;
  // The white-hot core, strongest where the beam is still tight.
  float core = d / (width * 0.6);
  light += vec3(1.0) * exp(-core * core) * strength * 0.9 * smoothstep(0.35, 0.02, fan);
  // The haze around it: the same colours, wide and faint.
  float haze = exp(-pow(d / (0.35 + fan), 2.0));
  light += mix(vec3(1.0, 0.55, 0.3), vec3(0.45, 0.4, 1.0), smoothstep(-0.3, 0.3, d)) * haze * 0.08 * strength;
  return light;
}

void main() {
  // Height -1..1; x as wide as the screen is.
  vec2 p = (gl_FragCoord.xy * 2.0 - resolution) / resolution.y;
  float t = time;

  // The main beam: up from the bottom edge, rising toward the left, slowly bending.
  float bend = 0.16 * sin(t * 0.21) + 0.07 * sin(t * 0.13 + 1.7);
  float y = -0.95 - 0.32 * p.x + (0.10 + bend) * sin(1.15 * p.x + 0.6 + 0.35 * sin(t * 0.17));
  float slope = -0.32 + (0.10 + bend) * 1.15 * cos(1.15 * p.x + 0.6 + 0.35 * sin(t * 0.17));
  // Tight and white at the right, fanning out into colours to the left; the fan breathes.
  float along = smoothstep(0.9, -1.9, p.x);
  float fan = (0.02 + 0.42 * along) * (0.85 + 0.15 * sin(t * 0.31));
  float width = 0.025 + 0.06 * along;
  // Light running along it, a little brighter in places.
  float shimmer = 0.8 + 0.2 * sin(p.x * 2.3 - t * 0.9) * sin(p.x * 0.7 + t * 0.4);
  vec3 col = beam(p, y, slope, fan, width, shimmer);

  // A fainter beam across the top right corner.
  float y2 = 1.04 - 0.28 * (p.x - 1.2) * (p.x - 1.2) + 0.05 * sin(t * 0.19);
  float slope2 = -0.56 * (p.x - 1.2);
  float along2 = smoothstep(0.8, 2.0, p.x);
  col += beam(p, y2, slope2, 0.01 + 0.12 * along2, 0.012 + 0.02 * along2, 0.5 * smoothstep(0.4, 1.3, p.x));

  // Highlights roll off to white rather than clip, then film grain, then a little darker at the edges.
  col = 1.0 - exp(-col * 1.3);
  col += (grain(gl_FragCoord.xy + fract(t * 7.0) * 311.0) - 0.5) * 0.035;
  col *= 1.0 - 0.25 * smoothstep(0.9, 2.2, length(p));
  color = vec4(max(col, 0.0), 1.0);
}
`

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`shader compile failed: ${gl.getShaderInfoLog(shader)}`)
  return shader
}

function start(canvas: HTMLCanvasElement, onReady: () => void): () => void {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 not supported')
  canvas.width = WIDTH
  canvas.height = HEIGHT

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
  gl.viewport(0, 0, WIDTH, HEIGHT)
  gl.uniform2f(gl.getUniformLocation(program, 'resolution'), WIDTH, HEIGHT)
  const uTime = gl.getUniformLocation(program, 'time')

  // Starts partway in, so the first frame isn't the same every time.
  let time = Math.random() * 100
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
    time += last === null ? 0 : Math.min((now - last) / 1000, 0.1) * SPEED
    last = now
    gl.uniform1f(uTime, time)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!shown) {
      shown = true
      onReady()
    }
  }
  raf = requestAnimationFrame(frame)

  return () => {
    cancelAnimationFrame(raf)
    markReleased(gl.canvas)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** The prism backdrop. Calls onUnavailable if WebGL2 can't run it. */
export function PrismBackground({ onUnavailable }: { onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // Hidden until its first frame is drawn, then faded in.
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      return start(canvas.current!, () => setReady(true))
    } catch (err) {
      console.error('steamtv: prism backdrop unavailable:', err)
      onUnavailable()
      return undefined
    }
  }, [onUnavailable])

  return <canvas className="stage-canvas" ref={canvas} style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.2s ease' }} />
}
