import { StudioBackground } from './StudioBackground'
import { useBackdropQuality } from '../performanceLook'
import type { Product } from './products'
import type { Placement } from './studio/scene'

// The Studio backdrop: the amber studio of the Console Studio screensaver, still, with the 8BitDo
// arcade stick standing on the floor in the lower right where the light falls. Drawn once (nothing
// moves), so it costs nothing after it appears. Without the model (anyone else's build) it's unavailable.

const STICK: Product = { model: 'private/joystick.vtm' }
const PLACE: Placement = { at: [0.75, 0.87], width: 0.26, turn: -0.7 }

export function StudioBackdrop({ onUnavailable }: { onUnavailable: () => void }) {
  const quality = useBackdropQuality()
  return (
    <StudioBackground
      product={STICK}
      tab="joystick"
      side={1}
      placement={PLACE}
      quality={quality === 'light' ? 'medium' : 'high'}
      show
      onReady={() => {}}
      onUnavailable={onUnavailable}
      fadeMs={800}
    />
  )
}
