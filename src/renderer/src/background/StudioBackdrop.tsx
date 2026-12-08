import { useCallback, useEffect, useState } from 'react'
import { StudioBackground } from './StudioBackground'
import { useBackdropQuality } from '../performanceLook'
import { NOT_CONSOLES, PRODUCTS, type Product } from './products'
import type { Placement } from './studio/scene'

// The Studio backdrop: the amber studio of the Console Studio screensaver, still, a model standing
// on the floor in the lower right where the light falls. A console's tab shows its console (the
// model its tab spins in the left bar); every other screen, Home included, the 8BitDo arcade stick.
// Each is drawn once (nothing moves), so it costs nothing after it appears; moving to another tab,
// the next fades in over the last. Without the models (anyone else's build) it's unavailable.

const STICK: Product = { model: 'private/joystick.vtm' }
const STICK_PLACE: Placement = { at: [0.8, 0.9], width: 0.26, turn: -0.7 }
/** A console is boxier than the stick: smaller across, so it looks about the same size. */
const CONSOLE_PLACE: Placement = { at: [0.8, 0.9], width: 0.19, turn: -0.6 }
const FADE_MS = 600

/** What stands in the corner on `screen`: its console, or the stick. */
function shownOn(screen: string): { id: string; product: Product } {
  const product = NOT_CONSOLES.has(screen) ? undefined : PRODUCTS[screen]
  return product ? { id: screen, product } : { id: 'joystick', product: STICK }
}

interface Layer {
  id: string
  product: Product
}

export function StudioBackdrop({ screen, onUnavailable }: { screen: string; onUnavailable: () => void }) {
  const quality = useBackdropQuality()
  const wanted = shownOn(screen)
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
      if (id === 'joystick') onUnavailable()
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
          placement={layer.product === STICK ? STICK_PLACE : CONSOLE_PLACE}
          quality={quality === 'light' ? 'medium' : 'high'}
          show
          onReady={() => ready(layer.id)}
          onUnavailable={() => failed(layer.id)}
          fadeMs={FADE_MS}
        />
      ))}
    </>
  )
}
