import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ConsoleBackdropQuality } from '../../../shared/types'
import { ProductBackground } from '../background/ProductBackground'
import { StudioBackground } from '../background/StudioBackground'
import { PRODUCTS, type Product } from '../background/products'
import { allTabs, useTabArrangement } from '../availableTabs'

/** How long one console fades into the next; the one underneath goes once the new one is fully up. */
const FADE_MS = 2000
/** How long each console holds once it's fully faded in (Console Studio's: long enough for most of the camera's descent). */
const HOLD_MS = 5000
const STUDIO_HOLD_MS = 8000
/** The next one starts loading this long before its turn, so it's ready to fade straight in. */
const PRELOAD_MS = 2500

/** Tabs with a backdrop of their own that isn't a console: Apps' TV, Video's VHS tapes, Music's turntable (Henry 2026-12-08). */
const NOT_CONSOLES = new Set(['apps', 'media', 'music'])
/** Console Studio's: the tapes are in it (Henry 2026-12-08), as on the website. */
const NOT_IN_STUDIO = new Set(['apps', 'music'])

/**
 * Framing for the screensaver only, over the tab backdrop's: the arcade cabinet is tall, and the
 * tab's framing (sized for low, wide consoles) crops its top and bottom, so here it's seen whole.
 */
const SAVER_FRAMING: Partial<Record<string, Partial<Product>>> = {
  arcade: { zoom: 0.5, shiftDown: -0.04 }
}

/** One console's turn: loading out of sight until `show`. */
interface Shot {
  key: number
  id: string
  show: boolean
}

let shotKeys = 0

/** The consoles you have tabs for, in the bar's order, each once (the 32X shares the Genesis). */
function yourConsoles(studio: boolean): string[] {
  const skip = studio ? NOT_IN_STUDIO : NOT_CONSOLES
  const seen = new Set<Product>()
  return allTabs().filter((id) => {
    const product = PRODUCTS[id]
    if (!product || skip.has(id) || seen.has(product)) return false
    seen.add(product)
    return true
  })
}

/**
 * The Consoles screensaver: each of your consoles' tab backdrops in turn, from a random one on, each
 * fading in over the last. One that can't load (no model in this build, no WebGL) is skipped.
 */
export function ConsoleShow({ studio = false }: { studio?: boolean }) {
  const hold = studio ? STUDIO_HOLD_MS : HOLD_MS
  const arrangement = useTabArrangement()
  const [quality, setQuality] = useState<ConsoleBackdropQuality | null>(null)
  const [down, setDown] = useState<string[]>([])
  // `arrangement` changes when the tabs do; allTabs() reads it.
  const consoles = useMemo(() => yourConsoles(studio).filter((id) => !down.includes(id)), [arrangement, down, studio])
  const [shots, setShots] = useState<Shot[]>([])
  const [ready, setReady] = useState<number[]>([])
  /** The current one's time is up: the next shows as soon as it's ready. */
  const [due, setDue] = useState(false)
  /** When the camera's swing began: every console joins it, so the camera keeps moving through each fade. */
  const epoch = useRef(performance.now())

  useEffect(() => {
    window.steamtv.getBackdrop().then((backdrop) => setQuality(backdrop.consoleBackdropQuality))
  }, [])

  const current = [...shots].reverse().find((shot) => shot.show)
  const pending = shots.find((shot) => !shot.show)
  const currentReady = !!current && ready.includes(current.key)
  const following = (id: string): string => consoles[(consoles.indexOf(id) + 1) % consoles.length]
  const queue = (after: string): void =>
    setShots((list) => (list.some((shot) => !shot.show) ? list : [...list, { key: shotKeys++, id: following(after), show: false }]))

  // To start (and again if every one shown so far has failed): a random console.
  useEffect(() => {
    if (shots.length === 0 && consoles.length > 0) {
      setShots([{ key: shotKeys++, id: consoles[Math.floor(Math.random() * consoles.length)], show: true }])
    }
  }, [consoles, shots.length])

  // Once it's drawn: the next one loads near the end of its time, and takes over at the end.
  useEffect(() => {
    if (!current || !currentReady || consoles.length < 2) return
    setDue(false)
    // Its time counts from when it started to fade in: the fade, then the hold.
    const load = setTimeout(() => queue(current.id), FADE_MS + hold - PRELOAD_MS)
    const turn = setTimeout(() => setDue(true), FADE_MS + hold)
    return () => {
      clearTimeout(load)
      clearTimeout(turn)
    }
  }, [current?.key, currentReady, consoles.length])

  // Its turn: shown when loaded (or a new one queued, if the one loading failed).
  useEffect(() => {
    if (!due || !current) return
    if (!pending) {
      if (consoles.length > 1) queue(current.id)
      return
    }
    if (!ready.includes(pending.key)) return
    setDue(false)
    setShots((list) => list.map((shot) => (shot.key === pending.key ? { ...shot, show: true } : shot)))
  }, [due, pending?.key, ready, consoles.length])

  // When the new one has faded up, the ones under it go (and their WebGL with them).
  useEffect(() => {
    if (!current || !currentReady) return
    const keep = current.key
    const timer = setTimeout(() => setShots((list) => list.filter((shot) => !shot.show || shot.key === keep)), FADE_MS)
    return () => clearTimeout(timer)
  }, [current?.key, currentReady])

  const onReady = (key: number): void => setReady((keys) => [...keys, key])
  const onFail = (failed: Shot): void => {
    setDown((ids) => [...ids, failed.id])
    setShots((list) => {
      const rest = list.filter((shot) => shot.key !== failed.key)
      // The one on screen failed with nothing under it: the one loading takes over, else start again.
      if (failed.show && !rest.some((shot) => shot.show)) {
        const next = rest.find((shot) => !shot.show)
        return next ? rest.map((shot) => (shot === next ? { ...shot, show: true } : shot)) : []
      }
      return rest
    })
  }

  if (!quality) return null
  return (
    <>
      {shots.map((shot) => (
        <ShotView key={shot.key} shot={shot} quality={quality} epoch={epoch.current} studio={studio} onReady={() => onReady(shot.key)} onFail={() => onFail(shot)} />
      ))}
    </>
  )
}

/** One console, with steady callbacks (ProductBackground restarts its scene when onUnavailable changes). */
function ShotView({
  shot,
  quality,
  epoch,
  studio,
  onReady,
  onFail
}: {
  shot: Shot
  quality: ConsoleBackdropQuality
  epoch: number
  studio: boolean
  onReady: () => void
  onFail: () => void
}) {
  const fail = useRef(onFail)
  useLayoutEffect(() => {
    fail.current = onFail
  })
  const unavailable = useCallback(() => fail.current(), [])
  const product = useMemo(() => (studio ? PRODUCTS[shot.id]! : { ...PRODUCTS[shot.id]!, ...SAVER_FRAMING[shot.id] }), [shot.id, studio])
  if (studio) {
    // Turned to show one side, then the other, turn about.
    return (
      <StudioBackground
        product={product}
        tab={shot.id}
        side={shot.key % 2 ? 1 : -1}
        quality={quality}
        show={shot.show}
        onReady={onReady}
        onUnavailable={unavailable}
        fadeMs={FADE_MS}
      />
    )
  }
  return (
    <ProductBackground
      product={product}
      quality={quality}
      show={shot.show}
      onReady={onReady}
      onUnavailable={unavailable}
      epoch={epoch}
      fadeMs={FADE_MS}
    />
  )
}
