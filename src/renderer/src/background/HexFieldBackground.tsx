import { useEffect, useRef, useState } from 'react'
import type { HexFieldColor } from '../../../shared/types'
import type { HexField } from './hexfield/scene'

/** A floor of hexagonal columns rising and falling in waves (hexfield/scene.ts). Calls onUnavailable if it can't run. */
export function HexFieldBackground({ color, onUnavailable }: { color: HexFieldColor; onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<HexField | null>(null)
  // The colours it starts with; changes after that go to the running scene.
  const colour = useRef(color)
  colour.current = color
  // Hidden until its first frame is drawn, then faded in.
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const fail = (err: unknown): void => {
      console.error('steamtv: hex field backdrop unavailable:', err)
      onUnavailable()
    }
    // Loaded on demand: three.js.
    import('./hexfield/scene')
      .then(({ startHexField }) => {
        if (!cancelled) field.current = startHexField(canvas.current!, colour.current, () => setReady(true), fail)
      })
      .catch(fail)
    return () => {
      cancelled = true
      field.current?.stop()
      field.current = null
    }
  }, [onUnavailable])

  useEffect(() => field.current?.setColor(color), [color])

  return <canvas className="stage-canvas" ref={canvas} style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.2s ease' }} />
}
