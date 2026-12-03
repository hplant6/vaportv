import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { clampLevel, DEFAULT_MUSIC_LEVEL, MUSIC_LEVEL_STEP } from '../../../shared/musicLevel'
import { MUSIC_CHANGED_EVENT } from '../music/musicEvents'
import { GRAB_CANCEL_EVENT, GRAB_MOVE_EVENT, type Direction } from '../input/focus'
import { playerState, setMusicLevel, subscribe } from '../music/player'

// A volume as a slider, on the D-pad: A picks it up (it takes left and right: down and up a
// step), A or up/down puts it down, B puts it back where it was. Moving off it puts it down too.
// Music's one volume in Settings → Audio as a row, and on Now playing as a round button with
// the level showing over it while it's picked up; ambience's as a row in Settings → Audio.

const useLevel = (): number => useSyncExternalStore(subscribe, () => playerState().level)

function useGrab(get: () => number = () => playerState().level, set: (level: number) => void = setMusicLevel): { grabbed: boolean; press: () => void; drop: () => void } {
  /** The level it had when picked up (null: not picked up). */
  const [before, setBefore] = useState<number | null>(null)
  useEffect(() => {
    if (before === null) return
    const onMove = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction === 'left' || direction === 'right') set(get() + (direction === 'right' ? MUSIC_LEVEL_STEP : -MUSIC_LEVEL_STEP))
      else setBefore(null)
    }
    const onCancel = (): void => {
      set(before)
      setBefore(null)
    }
    window.addEventListener(GRAB_MOVE_EVENT, onMove)
    window.addEventListener(GRAB_CANCEL_EVENT, onCancel)
    return () => {
      window.removeEventListener(GRAB_MOVE_EVENT, onMove)
      window.removeEventListener(GRAB_CANCEL_EVENT, onCancel)
    }
    // get and set: the slider's own, read fresh each time (refs inside them).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [before])
  return {
    grabbed: before !== null,
    press: () => setBefore((was) => (was === null ? get() : null)),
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

/** Settings' row for music: the name, the bar, the number. */
export function MusicVolumeSlider() {
  const level = useLevel()
  return <VolumeRow label="Music" level={level} get={() => playerState().level} set={setMusicLevel} />
}

/** How long after the last step ambience's level is saved (and the sound follows). */
const SAVE_AMBIENCE_MS = 250

/** Settings' row for ambience; `off` while it's set to None. */
export function AmbienceVolumeSlider({ off }: { off: boolean }) {
  const [level, setLevel] = useState<number | null>(null)
  const current = useRef<number>(DEFAULT_MUSIC_LEVEL)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    window.steamtv.getSettings().then((s) => {
      current.current = s.ambienceLevel
      setLevel(s.ambienceLevel)
    })
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  if (level === null) return null
  const set = (next: number): void => {
    const clamped = clampLevel(next)
    current.current = clamped
    setLevel(clamped)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      window.steamtv.setAmbienceLevel(clamped).then(() => window.dispatchEvent(new Event(MUSIC_CHANGED_EVENT)))
    }, SAVE_AMBIENCE_MS)
  }
  return <VolumeRow label="Ambience" level={level} get={() => current.current} set={set} off={off} />
}

/**
 * Settings' volume row: the name, the bar, the number. `get` and `set` read and change the level;
 * `off`: nothing to hear (ambience set to None), so it's dimmed and the cursor passes it by.
 */
export function VolumeRow({ label, level, get, set, off = false }: { label: string; level: number; get: () => number; set: (level: number) => void; off?: boolean }) {
  const { grabbed, press, drop } = useGrab(get, set)
  return (
    <button
      className={`setting-row volume-row${grabbed ? ' grabbed' : ''}${off ? ' off' : ''}`}
      tabIndex={-1}
      {...(off ? { disabled: true, 'aria-disabled': true } : { 'data-focusable': '' })}
      data-select-sound="move"
      {...(grabbed ? { 'data-grabbed': '' } : {})}
      role="slider"
      aria-label={`${label} volume`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={level}
      onClick={press}
      onBlur={drop}
    >
      <span className="volume-row-name">{grabbed ? `◀  ${label}  ▶` : label}</span>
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
