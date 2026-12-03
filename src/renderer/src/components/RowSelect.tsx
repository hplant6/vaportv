import { useRef, useState } from 'react'
import { OverStage } from './GooglePhotos'
import { SortMenu } from './SideBar'

/** About how tall one choice in the menu is, to tell whether it fits below its button. */
const OPTION_ROOM = 64

/**
 * A drop-down at the end of a settings row: its name and the current choice; A opens the choices
 * hanging from it (drawn over the stage, so a scrolling pane can't cut it off), and picking one
 * closes it. B closes it with nothing changed. A row's own options go in one of these, beside the
 * row's main choice (Settings → Backdrop: a backdrop's time of day, its colours).
 */
export function RowSelect<T extends string>({
  id,
  label,
  value,
  options,
  onPick
}: {
  /** Unique on the page: the cursor comes back to it when the menu closes. */
  id: string
  label: string
  value: T
  options: { id: T; name: string }[]
  onPick: (value: T) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState<{ top: number; left: number; width: number; height: number; up: boolean } | null>(null)
  const current = options.find((o) => o.id === value)?.name ?? value

  const open = (): void => {
    const stage = document.querySelector<HTMLElement>('.stage')
    const el = button.current
    if (!stage || !el) return
    const s = stage.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    // The app's laid out at 1080p and scaled to fit the TV: measured rects back to the stage's own pixels.
    const scale = s.width / stage.offsetWidth || 1
    setMenu({
      top: (b.top - s.top) / scale,
      left: (b.left - s.left) / scale,
      width: b.width / scale,
      height: b.height / scale,
      up: b.bottom + (options.length * OPTION_ROOM + 60) * scale > window.innerHeight
    })
  }

  return (
    <>
      <button
        ref={button}
        id={id}
        className={`row-select${menu ? ' open' : ''}`}
        tabIndex={-1}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        aria-label={`${label}: ${current}`}
        data-focusable=""
        data-select-sound="move"
        onClick={open}
      >
        <span className="row-select-text">
          {label}: {current}
        </span>
        <span className="side-bar-sort-arrow" aria-hidden="true" />
      </button>
      {menu && (
        <OverStage>
          <div className={`customize-menu-anchor row-select-anchor${menu.up ? ' up' : ''}`} style={{ top: menu.top, left: menu.left, width: menu.width, height: menu.height }}>
            <SortMenu
              sort={value}
              sorts={options}
              buttonId={id}
              onPick={(next) => {
                setMenu(null)
                if (next !== value) onPick(next as T)
              }}
              onClose={() => setMenu(null)}
            />
          </div>
        </OverStage>
      )}
    </>
  )
}
