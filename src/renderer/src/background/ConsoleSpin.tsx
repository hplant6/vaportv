import { useEffect, useRef, useState } from 'react'
import { useGpuGeneration } from './gpuRecovery'
import { PRODUCTS } from './products'
import { BACKDROP_CHANGED_EVENT } from './SeaBackground'

/** Whether `tab`'s console turns (its Customize → Backdrop → Spinning console), kept current as it's changed. Null until read. */
export function useSpinningConsoles(tab: string): boolean | null {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    const read = (): void => {
      window.steamtv.getSettings().then((s) => setOn(s.tabSpin[tab] ?? s.spinningConsoles))
    }
    read()
    window.addEventListener(BACKDROP_CHANGED_EVENT, read)
    return () => window.removeEventListener(BACKDROP_CHANGED_EVENT, read)
  }, [tab])
  return on
}

/**
 * `tab`'s console turning slowly (product/spin.ts), faded in once drawn: in the left bar, and on
 * the More screen's tile under the cursor (`className` sizes it). Nothing if it has no model (or
 * not in this build), WebGL fails, or the tab's Spinning console is off.
 */
export function ConsoleSpin({
  tab,
  className = 'side-bar-model',
  onReady,
  turnSeconds
}: {
  tab: string
  className?: string
  onReady?: () => void
  /** Seconds for one turn (spin.ts's own, unhurried, by default). */
  turnSeconds?: number
}) {
  const product = PRODUCTS[tab]
  const on = useSpinningConsoles(tab)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  // After the GPU's reset (waking from sleep), it starts again on a fresh canvas.
  const gpuGeneration = useGpuGeneration()

  useEffect(() => {
    if (!product || !on) return
    let stop: (() => void) | null = null
    let cancelled = false
    const fail = (err: unknown): void => {
      console.error(`steamtv: ${product.model} spin unavailable:`, err)
      setFailed(true)
    }
    // Loaded on demand: three.js and the glTF loader.
    import('./product/spin')
      .then(({ startSpin }) => {
        if (!cancelled && canvas.current) stop = startSpin(
          canvas.current,
          product,
          () => {
            setReady(true)
            onReady?.()
          },
          fail,
          turnSeconds
        )
      })
      .catch(fail)
    return () => {
      cancelled = true
      stop?.()
      setReady(false)
    }
  }, [product, on, gpuGeneration])

  // Still reading the setting: its space is kept, so the lists under it don't jump down when it's read.
  if (!product || on === false || failed) return null
  return <canvas key={gpuGeneration} className={`${className}${product.spin?.tall ? ' tall' : ''}${ready ? ' ready' : ''}`} ref={canvas} aria-hidden="true" />
}
