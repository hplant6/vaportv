import { useCallback, useEffect, useRef, useState } from 'react'
import { focus, focusDefault, useTrapCloseSlot } from '../input/focus'

// The intro video as pistonTV opens (Settings → General → Intro). It covers the page while
// the library loads, any button skips it, and it fades out into Home. Background music
// and the welcome tour wait for it (introDone).

const FADE_MS = 600
/** How long the sound output runs (silent) before the video starts. Over HDMI an idle output is
 *  suspended, and waking it the TV or receiver drops the first second or two while it locks on: the
 *  intro's opening sound went missing on the box (Henry 2026-12-11). Black meanwhile, as while loading. */
const WARM_MS = 2000

/** Opens the sound output with silence and keeps it open until the intro's done; resolves once it's
 *  been running WARM_MS. Without Web Audio, straight away. */
function warmAudio(): { warm: Promise<void>; stop: () => void } {
  let ctx: AudioContext | null = null
  try {
    ctx = new AudioContext()
    const source = ctx.createConstantSource()
    source.offset.value = 0
    source.connect(ctx.destination)
    source.start()
  } catch {
    return { warm: Promise.resolve(), stop: () => {} }
  }
  const running = ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {})
  const warm = running.then(() => new Promise<void>((resolve) => setTimeout(resolve, WARM_MS)))
  return { warm, stop: () => void ctx?.close().catch(() => {}) }
}

let finish: () => void = () => {}
/** Resolves once the opening intro has played (or straight away, with none). */
export const introDone = new Promise<void>((resolve) => (finish = resolve))

export function Intro() {
  const [url, setUrl] = useState<string | null>(null)
  // Black from the first frame until main says whether there's an intro, so Home never
  // shows for a moment before the video starts.
  const [deciding, setDeciding] = useState(true)
  // Started as pistonTV opens, alongside asking main for the intro, so the wait mostly overlaps loading.
  const audio = useRef<ReturnType<typeof warmAudio> | null>(null)

  useEffect(() => {
    audio.current = warmAudio()
    window.steamtv.intro
      .opening()
      .then((opening) => {
        if (opening) setUrl(opening)
        else {
          audio.current?.stop()
          finish()
        }
      })
      .catch(() => {
        audio.current?.stop()
        finish()
      })
      .finally(() => setDeciding(false))
  }, [])

  const done = useCallback(() => {
    audio.current?.stop()
    setUrl(null)
    finish()
  }, [])

  if (url) return <Player url={url} warm={audio.current?.warm ?? Promise.resolve()} onDone={done} />
  return deciding ? <div className="intro" aria-hidden="true" /> : null
}

function Player({ url, warm, onDone }: { url: string; warm: Promise<void>; onDone: () => void }) {
  const skip = useRef<HTMLButtonElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [leaving, setLeaving] = useState(false)
  // The cursor goes back where it was when the video ends, or to Home's first card.
  const before = useRef<Element | null>(document.activeElement)

  const end = useCallback(() => {
    if (leaving) return
    setLeaving(true)
    setTimeout(() => {
      onDone()
      const was = before.current
      if (was instanceof HTMLElement && was.isConnected && was.hasAttribute('data-focusable')) focus(was)
      else focusDefault()
    }, FADE_MS)
  }, [leaving, onDone])

  // A (or OK) presses the hidden Skip button; B closes the trap, as any dialog's. Home
  // loading underneath moves the cursor to its first card: it comes straight back, so
  // a press never reaches a card hidden behind the video.
  const closeSlot = useTrapCloseSlot()
  useEffect(() => {
    if (skip.current) focus(skip.current)
    const keep = (event: FocusEvent): void => {
      if (skip.current && event.target !== skip.current) skip.current.focus({ preventScroll: true })
    }
    closeSlot.current = end
    document.addEventListener('focusin', keep)
    return () => {
      closeSlot.current = null
      document.removeEventListener('focusin', keep)
    }
  }, [end])

  // Plays once the sound output is awake (warmAudio), not before.
  // (Skipped while it waits: it never starts.)
  useEffect(() => {
    if (leaving) return
    let live = true
    warm.then(() => {
      if (live) video.current?.play().catch(() => end())
    })
    return () => {
      live = false
    }
  }, [warm, leaving, end])

  // Fading out takes the sound down with it.
  useEffect(() => {
    if (!leaving || !video.current) return
    const el = video.current
    const step = el.volume / (FADE_MS / 50)
    const timer = setInterval(() => (el.volume = Math.max(0, el.volume - step)), 50)
    return () => clearInterval(timer)
  }, [leaving])

  return (
    <div className={`intro${leaving ? ' leaving' : ''}`} data-focus-trap="">
      <video ref={video} src={url} preload="auto" playsInline onEnded={end} onError={end} />
      <button ref={skip} className="intro-skip" tabIndex={-1} data-focusable="" data-select-sound="move" aria-label="Skip intro" onClick={end} />
    </div>
  )
}
