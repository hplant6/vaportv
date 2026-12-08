import { useEffect, useRef } from 'react'
import { stageHeight } from '../stage'

// The film grain from pistonTV's website (its "Please stand by" screen, vaportv-site grain.js, Henry's
// "chosen" tone): soft, large grain, a slow paper-like mottle and a strong vignette. There it's drawn
// on a flat brown; here it lies over whatever's under it (the screensaver's Console crane) as an
// overlay blend, so a dark surface comes out as the site's does: its colour times the grain.

/** The site's surface colour (grain.js TONES.chosen.color). */
export const STANDBY_BROWN = '#21150d'

/** grain.js's chosen tone: cell size (stage px), grain, smooth/blocky, mottle, vignette, new grain per second. */
const TONE = { size: 3.1, amount: 0.11, soft: 0.99, mottle: 0.08, vignette: 0.91, fps: 36 }

const VERTEX = 'attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }'

// As grain.js, but instead of the surface colour times (grain × vignette) it writes half of that
// factor as grey: an overlay blend of grey g over a dark colour c gives c × 2g, the site's result.
const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uSeed, uDrift, uSize, uAmount, uSoft, uMottle, uVignette;
float hash(vec2 p, float s) {
  p = fract(p * vec2(123.34, 456.21) + s * vec2(0.731, 0.317));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p, float s) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i, s), hash(i + vec2(1.0, 0.0), s), u.x), mix(hash(i + vec2(0.0, 1.0), s), hash(i + 1.0, s), u.x), u.y);
}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 g = px / uSize;
  float n = mix(hash(floor(g), uSeed), vnoise(g, uSeed), uSoft) - 0.5;
  float m = vnoise(px / 220.0 + vec2(uDrift, uDrift * 0.6), 3.0) - 0.5;
  float k = 1.0 + n * uAmount * 2.0 + m * uMottle * 2.0;
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  k *= 1.0 - uVignette * dot(q, q) * 1.6;
  gl_FragColor = vec4(vec3(0.5 * k), 1.0);
}`

/** The grain over the stage, `fps` new frames a second (film's rate reads as grain; the screen's as fizz). Nothing without WebGL. */
export function FilmGrain() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    const gl = el?.getContext('webgl', { alpha: false, antialias: false })
    if (!el || !gl) return
    const shader = (type: number, src: string): WebGLShader => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      return sh
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('steamtv: film grain:', gl.getProgramInfoLog(prog))
      return
    }
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, name)
    // Drawn at the stage's own size (1920 wide), so the grain is the same size on every screen.
    el.width = 1920
    el.height = stageHeight()
    gl.viewport(0, 0, el.width, el.height)
    gl.uniform2f(u('uRes'), el.width, el.height)
    gl.uniform1f(u('uSize'), TONE.size)
    gl.uniform1f(u('uAmount'), TONE.amount)
    gl.uniform1f(u('uSoft'), TONE.soft)
    gl.uniform1f(u('uMottle'), TONE.mottle)
    gl.uniform1f(u('uVignette'), TONE.vignette)

    const t0 = performance.now()
    let last = 0
    let raf = 0
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (document.hidden || now - last < 1000 / TONE.fps) return
      last = now
      gl.uniform1f(u('uSeed'), Math.floor(((now - t0) / 1000) * TONE.fps) % 997)
      gl.uniform1f(u('uDrift'), (now - t0) / 9000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])

  return <canvas className="film-grain" ref={canvas} aria-hidden="true" />
}
