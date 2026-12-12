import { useEffect, useState } from 'react'
import { BACKDROP_CHANGED_EVENT } from './SeaBackground'
import { StudioDust } from './StudioDust'
import { scrollWay } from './studio/scrollMotion'
import { StudioBackground } from './StudioBackground'
import { useBackdropQuality } from '../performanceLook'
import type { Product } from './products'
import type { Placement } from './studio/scene'

// The Studio backdrop: the amber studio of the Console Studio screensaver, empty (Henry 2026-12-11:
// the console models standing in it were distracting; the tabs' own models are enough). The camera goes
// the way you scroll (down, up or sideways) and back when you stop, drawn only while it moves, and fine
// dust drifts in the light (StudioDust); Settings → Performance → Studio motion off, it's drawn once and
// holds still. Without the private set (anyone else's build) it's unavailable.

/** The studio with nothing in it. */
const EMPTY: Product = { model: '' }
const PLACE = { at: [0.8, 0.85], width: 0.36, bulk: 0.2, turn: -0.6 } satisfies Placement
const MOVING = { ...PLACE, follow: scrollWay }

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

export function StudioBackdrop({ onUnavailable }: { screen: string; onUnavailable: () => void }) {
  const quality = useBackdropQuality()
  const motion = useStudioMotion()
  return (
    <>
      <StudioBackground
        product={EMPTY}
        tab="empty"
        side={1}
        placement={motion ? MOVING : PLACE}
        quality={quality === 'light' ? 'medium' : 'high'}
        show
        onReady={() => undefined}
        onUnavailable={onUnavailable}
        fadeMs={FADE_MS}
      />
      {motion && <StudioDust />}
    </>
  )
}
