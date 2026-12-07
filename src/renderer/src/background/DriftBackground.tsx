import { useEffect, useRef } from 'react'
import type { DriftSpeed } from '../../../shared/types'
import { pacer } from './pace'

// Gradient Drift (Henry, 2026-12-07): six big gradients laid over each other with overlay and
// difference blending, from a pen Henry brought. In the pen they follow the mouse: each
// gradient's centre is pushed by the pointer's offset from the middle of the page, some with it
// and some against it, so the colours fold through each other as it moves. Here nobody's moving
// a mouse, so a pretend one goes round the edges of the screen, a lap at a time, at the
// Speed in Settings → Backdrop.
// Plain CSS: the browser draws the gradients; all this does is move the pointer (two CSS
// variables) each frame.

/** Seconds for the pretend pointer to go once round the screen, for each Speed. */
const LAP_SECONDS: Record<DriftSpeed, number> = { slow: 120, gentle: 60, lively: 30 }

/** The corners of its lap are rounded off by this share of the shorter half-side, so it doesn't jolt round them. */
const CORNER = 0.35

/**
 * The pointer's offset from the middle of a w×h screen, `along` (0..1) of the way round its edges:
 * a rounded rectangle, clockwise from the middle of the top, at an even speed.
 */
export function lapPoint(w: number, h: number, along: number): { x: number; y: number } {
  const a = w / 2
  const b = h / 2
  const r = Math.min(a, b) * CORNER
  const top = a - r // half of each straight along the top and bottom
  const side = b - r // half of each straight down the sides
  const arc = (Math.PI / 2) * r
  // The lap, piece by piece: a straight (from, direction) or a corner (its centre, starting angle).
  type Piece = { length: number; at: (d: number) => { x: number; y: number } }
  const straight = (x0: number, y0: number, dx: number, dy: number, length: number): Piece => ({ length, at: (d) => ({ x: x0 + dx * d, y: y0 + dy * d }) })
  const corner = (cx: number, cy: number, start: number): Piece => ({
    length: arc,
    // Clockwise on screen (y down): the angle goes up.
    at: (d) => ({ x: cx + r * Math.cos(start + d / r), y: cy + r * Math.sin(start + d / r) })
  })
  const pieces: Piece[] = [
    straight(0, -b, 1, 0, top),
    corner(top, -side, -Math.PI / 2),
    straight(a, -side, 0, 1, 2 * side),
    corner(top, side, 0),
    straight(top, b, -1, 0, 2 * top),
    corner(-top, side, Math.PI / 2),
    straight(-a, side, 0, -1, 2 * side),
    corner(-top, -side, Math.PI),
    straight(-top, -b, 1, 0, top)
  ]
  const total = pieces.reduce((sum, p) => sum + p.length, 0)
  let d = (((along % 1) + 1) % 1) * total
  for (const piece of pieces) {
    if (d <= piece.length) return piece.at(d)
    d -= piece.length
  }
  return { x: 0, y: -b }
}

const LAYERS: React.CSSProperties = {
  backgroundImage: [
    'linear-gradient(115deg, rgb(211 255 215), rgb(0 0 0))',
    'radial-gradient( 90% 100% at calc( 50% + var(--x)) calc( 0% + var(--y)), rgb(200 200 200), rgb(22 0 45))',
    'radial-gradient(100% 100% at calc( 80% - var(--x)) calc( 0% - var(--y)), rgb(250 255 0), rgb(36 0 0))',
    'radial-gradient(150% 210% at calc(100% + var(--x)) calc( 0% + var(--y)), rgb(20 175 125), rgb(0 10 255))',
    'radial-gradient(100% 100% at calc(100% - var(--x)) calc(30% - var(--y)), rgb(255 77 0), rgb(0 200 255))',
    'linear-gradient(60deg, rgb(255 0 0), rgb(120 86 255))'
  ].join(', '),
  backgroundBlendMode: 'overlay, overlay, difference, difference, difference, normal'
}

/** The gradient backdrop, its pretend pointer going round at `speed`. */
export function DriftBackground({ speed }: { speed: DriftSpeed }) {
  const layer = useRef<HTMLDivElement>(null)
  // The current speed, read each frame, so a change carries on from where the pointer is.
  const lap = useRef(LAP_SECONDS[speed])
  lap.current = LAP_SECONDS[speed]

  useEffect(() => {
    const el = layer.current!
    // Starts somewhere round the lap, so the first frame isn't the same every time.
    let along = Math.random()
    let last: number | null = null
    let raf = 0
    const pace = pacer()
    const place = (): void => {
      // In the stage's own pixels (it's scaled up to the screen as a whole).
      const { x, y } = lapPoint(el.clientWidth, el.clientHeight, along)
      el.style.setProperty('--x', `${x.toFixed(1)}px`)
      el.style.setProperty('--y', `${y.toFixed(1)}px`)
    }
    place()
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      // Nothing to draw for while a game or app is in front; pick up where it left off.
      if (document.hidden) {
        last = null
        return
      }
      if (!pace(now)) return
      along += last === null ? 0 : Math.min((now - last) / 1000, 0.1) / lap.current
      last = now
      place()
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return <div className="stage-bg" ref={layer} style={LAYERS} />
}
