import { useEffect, useRef, useState } from 'react'
import type { DotWaveColor, DotWaveSpeed } from '../../../shared/types'
import type { DotWave } from './dotwave/scene'

/** A field of dots rolling in slow swells (dotwave/scene.ts). Calls onUnavailable if it can't run. */
export function DotWaveBackground({ color, speed, onUnavailable }: { color: DotWaveColor; speed: DotWaveSpeed; onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const wave = useRef<DotWave | null>(null)
  // The colour and speed it starts with; changes after that go to the running scene.
  const options = useRef({ color, speed })
  options.current = { color, speed }
  // Hidden until its first frame is drawn, then faded in.
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const fail = (err: unknown): void => {
      console.error('steamtv: dot wave backdrop unavailable:', err)
      onUnavailable()
    }
    // Loaded on demand: three.js.
    import('./dotwave/scene')
      .then(({ startDotWave }) => {
        if (!cancelled) wave.current = startDotWave(canvas.current!, options.current.color, options.current.speed, () => setReady(true), fail)
      })
      .catch(fail)
    return () => {
      cancelled = true
      wave.current?.stop()
      wave.current = null
    }
  }, [onUnavailable])

  useEffect(() => wave.current?.set(color, speed), [color, speed])

  return <canvas className="stage-canvas" ref={canvas} style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.2s ease' }} />
}
