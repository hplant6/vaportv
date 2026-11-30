import { useEffect, useState, useSyncExternalStore } from 'react'
import { MUSIC_LEVEL_STEP } from '../../../shared/musicLevel'
import { GRAB_CANCEL_EVENT, GRAB_MOVE_EVENT, type Direction } from '../input/focus'
import { playerState, setMusicLevel, subscribe } from '../music/player'

// Music's one volume as a slider, on the D-pad: A picks it up (it takes left and right: down
// and up a step), A or up/down puts it down, B puts it back where it was. Moving off it puts it
// down too. In Settings → Music & sounds as a row; on Now playing as a round button with the
// level showing over it while it's picked up.

const useLevel = (): number => useSyncExternalStore(subscribe, () => playerState().level)

function useGrab(): { grabbed: boolean; press: () => void; drop: () => void } {
  /** The level it had when picked up (null: not picked up). */
  const [before, setBefore] = useState<number | null>(null)
  useEffect(() => {
    if (before === null) return
    const onMove = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction === 'left' || direction === 'right') setMusicLevel(playerState().level + (direction === 'right' ? MUSIC_LEVEL_STEP : -MUSIC_LEVEL_STEP))
      else setBefore(null)
    }
    const onCancel = (): void => {
      setMusicLevel(before)
      setBefore(null)
    }
    window.addEventListener(GRAB_MOVE_EVENT, onMove)
    window.addEventListener(GRAB_CANCEL_EVENT, onCancel)
    return () => {
      window.removeEventListener(GRAB_MOVE_EVENT, onMove)
      window.removeEventListener(GRAB_CANCEL_EVENT, onCancel)
    }
  }, [before])
  return {
    grabbed: before !== null,
    press: () => setBefore((was) => (was === null ? playerState().level : null)),
    drop: () => setBefore(null)
  }
}

/** A speaker, with as many waves as the level has. */
function Speaker({ level }: { level: number }) {
  return (
    <>
      <path className="fill" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {level === 0 && <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      {level > 0 && <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />}
      {level > 40 && <path d="M18 7a7 7 0 0 1 0 10" />}
    </>
  )
}

/** Settings' row: the name, the bar, the number. */
export function MusicVolumeSlider() {
  const level = useLevel()
  const { grabbed, press, drop } = useGrab()
  return (
    <button
      className={`setting-row volume-row${grabbed ? ' grabbed' : ''}`}
      tabIndex={-1}
      data-focusable=""
      data-select-sound="move"
      {...(grabbed ? { 'data-grabbed': '' } : {})}
      role="slider"
      aria-label="Music volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={level}
      onClick={press}
      onBlur={drop}
    >
      <span className="volume-row-name">{grabbed ? '◀  Volume  ▶' : 'Volume'}</span>
      <span className="volume-track" aria-hidden="true">
        <span className="volume-fill" style={{ width: `${level}%` }} />
      </span>
      <span className="volume-value">{level}</span>
    </button>
  )
}

/** Now playing's button: a speaker; picked up, the level over it. `onUse`: keeps the player's controls showing. */
export function MusicVolumeButton({ onUse }: { onUse: () => void }) {
  const level = useLevel()
  const { grabbed, press, drop } = useGrab()
  useEffect(() => {
    if (grabbed) onUse()
  }, [grabbed, level, onUse])
  return (
    <button
      className={`media-button volume-button${grabbed ? ' grabbed' : ''}`}
      tabIndex={-1}
      data-focusable=""
      data-select-sound="move"
      {...(grabbed ? { 'data-grabbed': '' } : {})}
      role="slider"
      aria-label={`Volume: ${level}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={level}
      onClick={() => (onUse(), press())}
      onBlur={drop}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <Speaker level={level} />
      </svg>
      <span className="media-button-label">{grabbed ? 'Left and right: volume' : `Volume ${level}`}</span>
      {grabbed && (
        <span className="volume-pop" aria-hidden="true">
          <span className="volume-track">
            <span className="volume-fill" style={{ width: `${level}%` }} />
          </span>
          <span className="volume-value">{level}</span>
        </span>
      )}
    </button>
  )
}
