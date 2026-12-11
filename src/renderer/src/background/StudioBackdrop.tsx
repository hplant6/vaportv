import { useCallback, useEffect, useState } from 'react'
import { BACKDROP_CHANGED_EVENT } from './SeaBackground'
import { StudioDust } from './StudioDust'
import { scrollWay } from './studio/scrollMotion'
import { StudioBackground } from './StudioBackground'
import { useBackdropQuality } from '../performanceLook'
import { NOT_CONSOLES, PRODUCTS, type Product } from './products'
import { useTabLayout } from '../theme'
import type { Placement } from './studio/scene'

// The Studio backdrop: the amber studio of the Console Studio screensaver, still, a model standing
// on the floor in the lower right where the light falls. A console's tab shows its console (the
// model its tab spins in the left bar), Music its turntable; every other screen, Home included, the 8BitDo arcade stick.
// The camera goes the way you scroll (down, up or sideways) and back when you stop, drawn only while it moves, and dust drifts in the
// light (StudioDust); Settings → Performance → Studio motion off, each is drawn once and holds still. Moving to another tab, the next fades in over the last. Without the models (anyone else's build) it's unavailable.

const STICK: Product = { model: 'private/joystick.vtm' }
/** The studio with nothing in it: every screen's in List (Henry: list view has its own models). */
const EMPTY: Product = { model: '' }
const STICK_PLACE = { at: [0.8, 0.9], width: 0.26, turn: -0.7 } satisfies Placement
/** Consoles by their bulk (a PS2 as big as a GameCube), none longer than 0.36 of the view's height. */
const CONSOLE_PLACE = { at: [0.8, 0.85], width: 0.36, bulk: 0.2, turn: -0.6 } satisfies Placement
const MOVING = { stick: { ...STICK_PLACE, follow: scrollWay }, console: { ...CONSOLE_PLACE, follow: scrollWay } }
const STILL = { stick: STICK_PLACE, console: CONSOLE_PLACE }

/** Settings → Performance → Studio motion, kept current as it's changed. */
function useStudioMotion(): boolean {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const read = (): void => {
      window.steamtv.getSettings().then((s) => setOn(s.studioMotion))
    }
    read()
    window.addEventListener(BACKDROP_CHANGED_EVENT, read)
    return () => window.removeEventListener(BACKDROP_CHANGED_EVENT, read)
  }, [])
  return on
}
const FADE_MS = 600

/** Shows the stick, not its own model: Arcade's cabinet would fill the screen at the consoles' scale.
 *  Music shows its turntable (Henry 2026-12-08). */
const STICK_TABS = new Set([...[...NOT_CONSOLES].filter((tab) => tab !== 'music'), 'arcade'])

/** What stands in the corner on `screen`: its console, or the stick. */
function shownOn(screen: string): { id: string; product: Product } {
  const product = STICK_TABS.has(screen) ? undefined : PRODUCTS[screen]
  return product ? { id: screen, product } : { id: 'joystick', product: STICK }
}

interface Layer {
  id: string
  product: Product
}

export function StudioBackdrop({ screen, onUnavailable }: { screen: string; onUnavailable: () => void }) {
  const quality = useBackdropQuality()
  const motion = useStudioMotion()
  const places = motion ? MOVING : STILL
  const list = useTabLayout() === 'list'
  const wanted = list ? { id: 'empty', product: EMPTY } : shownOn(screen)
  // The one showing and, while it loads, the one coming in over it (a console whose model can't load: the stick).
  const [layers, setLayers] = useState<Layer[]>([wanted])
  const [down, setDown] = useState<string[]>([])
  const next = down.includes(wanted.id) ? shownOn('') : wanted
  useEffect(() => {
    setLayers((now) => (now[now.length - 1].product === next.product ? now : [...now.slice(-1), next]))
  }, [next.product, next.id])

  // Once the newest is drawn, the one under it goes when the fade's done.
  const ready = useCallback((id: string) => {
    setTimeout(() => setLayers((now) => (now[now.length - 1].id === id ? now.slice(-1) : now)), FADE_MS)
  }, [])
  const failed = useCallback(
    (id: string) => {
      if (id === 'joystick' || id === 'empty') onUnavailable()
      else setDown((was) => [...was, id])
    },
    [onUnavailable]
  )

  return (
    <>
      {layers.map((layer) => (
        <StudioBackground
          key={layer.id}
          product={layer.product}
          tab={layer.id}
          side={1}
          placement={layer.product === STICK ? places.stick : places.console}
          quality={quality === 'light' ? 'medium' : 'high'}
          show
          onReady={() => ready(layer.id)}
          onUnavailable={() => failed(layer.id)}
          fadeMs={FADE_MS}
        />
      ))}
      {motion && <StudioDust />}
    </>
  )
}
