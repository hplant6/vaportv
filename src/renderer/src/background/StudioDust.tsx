import { useEffect, useRef } from 'react'
import { pacer } from './pace'
import { stageHeight } from '../stage'

// Dust drifting in the Studio backdrop's light (StudioBackdrop.tsx): many fine motes in
// the air over the lower right, where the light falls, brightest in the middle of it and gone at its
// edges, so the light reads as a beam through real air. A 2D canvas over just that part of the
// screen, at 24 frames a second: the 3D studio under it is never redrawn for it.

const STAGE_W = 1920
/** The part of the screen the dust is drawn over (shares of the stage), and the light's middle and reach in it. */
const AREA = { x: 0.45, y: 0.1, w: 0.55, h: 0.9 }
const LIGHT = { x: 0.74, y: 0.55, rx: 0.26, ry: 0.42 }
/** Fine and plentiful (Henry 2026-12-11: was 180 motes of 3–12px). */
const MOTES = 720
const FPS = 24

interface Mote {
  x: number
  y: number
  /** 0 far … 1 near: nearer is bigger, softer, quicker. */
  z: number
  vx: number
  vy: number
  phase: number
  spin: number
}

/** A soft round speck, drawn once and stamped at every mote's size. */
function speck(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  // A firm core, so even a mote a pixel or two across still catches the light.
  grad.addColorStop(0, 'rgba(255, 240, 210, 1)')
  grad.addColorStop(0.4, 'rgba(255, 230, 188, 0.85)')
  grad.addColorStop(0.65, 'rgba(255, 220, 170, 0.3)')
  grad.addColorStop(1, 'rgba(255, 210, 150, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  return c
}

export function StudioDust() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stageH = stageHeight()
  const w = Math.round(STAGE_W * AREA.w)
  const h = Math.round(stageH * AREA.h)

  useEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    const dot = speck()
    const rand = (a: number, b: number): number => a + Math.random() * (b - a)
    const motes: Mote[] = Array.from({ length: MOTES }, () => {
      const z = Math.random() ** 1.6
      return { x: rand(0, w), y: rand(0, h), z, vx: rand(-4, 7) * (0.5 + z), vy: rand(-3, 5) * (0.5 + z), phase: rand(0, Math.PI * 2), spin: rand(0.3, 1.2) }
    })
    // The light's middle and reach, in this canvas's pixels.
    const cx = (LIGHT.x - AREA.x) * STAGE_W
    const cy = (LIGHT.y - AREA.y) * stageH
    const rx = LIGHT.rx * STAGE_W
    const ry = LIGHT.ry * stageH

    const pace = pacer(FPS)
    let last = 0
    let raf = 0
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (document.hidden || !pace(now)) return
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      const t = now / 1000
      g.clearRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'
      for (const m of motes) {
        // Drifting on the air, with a slow sway, wrapping round the edges.
        m.x += (m.vx + Math.sin(t * 0.4 + m.phase) * 4) * dt
        m.y += (m.vy + Math.cos(t * 0.3 + m.phase * 1.7) * 3) * dt
        if (m.x < -10) m.x += w + 20
        else if (m.x > w + 10) m.x -= w + 20
        if (m.y < -10) m.y += h + 20
        else if (m.y > h + 10) m.y -= h + 20
        const dx = (m.x - cx) / rx
        const dy = (m.y - cy) / ry
        const lit = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy))
        if (lit <= 0) continue
        // Catching the light as it turns: a slow glint.
        const glint = 0.7 + 0.3 * Math.sin(t * m.spin + m.phase)
        g.globalAlpha = Math.min(1, Math.sqrt(lit) * glint)
        const size = 2 + m.z * m.z * 5
        g.drawImage(dot, m.x - size / 2, m.y - size / 2, size, size)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [w, h, stageH])

  return (
    <canvas
      ref={canvas}
      className="stage-canvas studio-dust"
      width={w}
      height={h}
      style={{ left: `${AREA.x * 100}%`, top: `${AREA.y * 100}%`, width: `${AREA.w * 100}%`, height: `${AREA.h * 100}%`, pointerEvents: 'none' }}
    />
  )
}
