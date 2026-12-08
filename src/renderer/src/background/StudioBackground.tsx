import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ConsoleBackdropQuality } from '../../../shared/types'
import type { Product } from './products'
import type { Placement } from './studio/scene'

/**
 * One model in the amber studio (studio/scene.ts): a console in the Console Studio screensaver, or the Studio backdrop's arcade stick (studio/scene.ts): loads out of
 * sight until `show`, then fades in as the camera starts coming down onto it. onReady once its
 * first frame is drawn; onUnavailable if it can't run (no model in this build, no WebGL).
 */
export function StudioBackground({
  product,
  tab,
  side,
  placement = 'mark',
  quality,
  show,
  onReady,
  onUnavailable,
  fadeMs
}: {
  product: Product
  tab: string
  side: 1 | -1
  placement?: Placement
  quality: ConsoleBackdropQuality
  show: boolean
  onReady: () => void
  onUnavailable: () => void
  fadeMs: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const callbacks = useRef({ onReady, onUnavailable })
  useLayoutEffect(() => {
    callbacks.current = { onReady, onUnavailable }
  })
  // When it began to show, drawn: the camera's descent counts from there (not from the first
  // console's `show`, which comes before it has loaded).
  const shownAt = useRef<number | null>(null)
  useEffect(() => {
    if (show && ready && shownAt.current === null) shownAt.current = performance.now()
  }, [show, ready])

  useEffect(() => {
    let stop: (() => void) | null = null
    let cancelled = false
    const fail = (err: unknown): void => {
      console.error(`steamtv: studio ${product.model} unavailable:`, err)
      callbacks.current.onUnavailable()
    }
    import('./studio/scene')
      .then(({ startStudio }) => {
        if (cancelled || !canvas.current) return
        stop = startStudio(canvas.current, product, tab, quality, () => shownAt.current, side, placement, () => {
          setReady(true)
          callbacks.current.onReady()
        }, fail)
      })
      .catch(fail)
    return () => {
      cancelled = true
      stop?.()
    }
  }, [product, tab, quality, side, placement])

  return <canvas className="stage-canvas" ref={canvas} style={{ opacity: ready && show ? 1 : 0, transition: `opacity ${fadeMs}ms ease-in-out` }} />
}
