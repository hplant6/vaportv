import { useEffect, useRef } from 'react'
import type { MusicKind } from '../../../shared/types'
import { introDone } from './Intro'
import { SOUND_OFF_EVENT } from '../input/focus'
import { isFront, onFrontChange } from '../front'
import { registerDiagnostics } from '../diagnostics'
import { trail } from '../trail'
import { heldFactor, SOUND_HOLD_EVENT } from '../soundHold'
import { MUSIC_CHANGED_EVENT, MUSIC_HOLD_EVENT } from '../music/musicEvents'
import { isSoundOff, SOUND_TOGGLED_EVENT, toggleSoundOff } from '../music/soundOff'
import { startMusic } from '../music/player'

export { MUSIC_CHANGED_EVENT }

const FADE_MS = 1200
/** Held (Files or a film playing, voice search listening): out quickly, so it's quiet at once. */
const HOLD_FADE_MS = 300
/** How often a layer that should be sounding is checked, and started again if it isn't (a missed return to the front, the box waking). */
const WATCH_MS = 3000

/**
 * Background sound: music (Settings' choice, through the one music player, music/player.ts), with
 * the ambience under it, played here as a layer of its own.
 */
export function BackgroundMusic() {
  useEffect(() => {
    startMusic()
    window.addEventListener(SOUND_OFF_EVENT, toggleSoundOff)
    return () => window.removeEventListener(SOUND_OFF_EVENT, toggleSoundOff)
  }, [])
  return <Layer kind="ambience" />
}

/**
 * One layer, playing quietly: its track looping, a playlist's tracks in turn, or (shuffled)
 * a random track after each ends. It fades out and pauses while a game or app is in front, and fades back in on return (front.ts).
 */
function Layer({ kind }: { kind: MusicKind }) {
  const audio = useRef<HTMLAudioElement>(null)
  const target = useRef(0)

  useEffect(() => {
    const el = audio.current!
    let fade: ReturnType<typeof setInterval> | undefined
    let playlist: string[] = []
    let files: string[] = []
    /** Each track's loudness gain (null: not measured yet); the layer's volume. */
    let gains: (number | null)[] = []
    let base = 0
    let random = false

    /**
     * The volume for the track that's on: the layer's, times its loudness gain, so a loud
     * master sits as quietly as the included music. Not known yet: asked for (measured once),
     * and faded to when it comes.
     */
    const level = (): void => {
      const at = playlist.indexOf(el.src)
      const gain = gains[at]
      target.current = Math.min(1, base * (gain ?? 1))
      if (gain === null && files[at]) {
        gains[at] = 1
        void window.steamtv.music.loudness(files[at]).then((g) => {
          if (g === null) return
          gains[at] = g
          if (playlist.indexOf(el.src) !== at) return
          target.current = Math.min(1, base * g)
          if (!el.paused) fadeTo(target.current)
        })
      }
    }

    const show = (): void => level()

    const fadeTo = (to: number, then?: () => void, ms = FADE_MS): void => {
      clearInterval(fade)
      // Well down while Claude or Translate is open (soundHold.ts).
      const volume = to * heldFactor()
      const step = (volume - el.volume) / (ms / 50)
      fade = setInterval(() => {
        const next = el.volume + step
        if (Math.abs(volume - el.volume) <= Math.abs(step) || step === 0) {
          el.volume = Math.max(0, Math.min(1, volume))
          clearInterval(fade)
          then?.()
        } else {
          el.volume = Math.max(0, Math.min(1, next))
        }
      }, 50)
    }

    // Not over the intro video: it has its own sound.
    let introOver = false
    let held = false
    /** The track that last wouldn't play (logged once). */
    let failed = ''
    const start = (): void => {
      if (!introOver || held || isSoundOff() || !el.src || !isFront()) return
      el.play()
        .then(() => {
          trail(`music ${kind}: playing`)
          fadeTo(target.current)
        })
        .catch((err: unknown) => {
          // Paused again before it began (an app opening) isn't a failure.
          if ((err as Error)?.name === 'AbortError' || failed === el.src) return
          // Once per track: the watch tries again every few seconds.
          failed = el.src
          console.error(`steamtv: ${kind}: couldn't play ${decodeURIComponent(el.src.split('/').pop() ?? '')}: ${(err as Error)?.name}: ${(err as Error)?.message}`)
        })
    }
    introDone.then(() => {
      introOver = true
      start()
    })

    // el.src reads back absolute; built-in tracks come as page-relative paths.
    const absolute = (url: string): string => new URL(url, document.baseURI).href
    /** A random track from the playlist, not the one just played if there's a choice. */
    const pick = (): string => {
      const others = playlist.length > 1 ? playlist.filter((url) => url !== el.src) : playlist
      return others[Math.floor(Math.random() * others.length)]
    }

    const load = (): void => {
      window.steamtv.getMusic().then((layers) => {
        const { urls, shuffle, volume } = layers[kind]
        base = volume
        target.current = volume
        gains = layers[kind].gains ?? urls.map(() => 1)
        playlist = urls.map(absolute)
        files = layers[kind].files
        trail(`music ${kind}: loaded ${playlist.length} tracks${shuffle ? ', shuffled' : ''}`)
        if (playlist.length === 0) {
          fadeTo(0, () => {
            el.pause()
            el.removeAttribute('src')
            show()
          })
          return
        }
        // One track loops; several move on as each ends.
        el.loop = !shuffle && playlist.length === 1
        random = shuffle
        // Keep playing what's on if it's still in the list (a volume change, or Shuffle over the same track).
        if (!playlist.includes(el.src)) {
          el.src = shuffle ? pick() : playlist[0]
          el.volume = 0
        }
        show()
        start()
      })
    }

    /** The track after this one: a random one when shuffled, else the next, round to the first again. */
    const following = (): string => (random ? pick() : playlist[(playlist.indexOf(el.src) + 1) % playlist.length])

    const onEnded = (): void => {
      if (el.loop || playlist.length === 0) return
      el.src = following()
      show()
      // To this song's own level (a loud master quieter).
      el.play().then(() => fadeTo(target.current)).catch(() => {})
    }

    const onBlur = (): void => {
      if (!el.paused) trail(`music ${kind}: pausing (pistonTV behind something)`)
      fadeTo(0, () => el.pause())
    }
    // Claude or Translate opening or closing: down to a murmur, or back up (only if it's sounding).
    const onSoundHold = (): void => {
      if (!el.paused) fadeTo(target.current)
    }
    window.addEventListener(SOUND_HOLD_EVENT, onSoundHold)
    const onSoundToggled = (): void => (isSoundOff() ? fadeTo(0, () => el.pause(), HOLD_FADE_MS) : start())
    // Counted: the Music app can hold it while a video or Claude holds it too, and it comes back once all let go.
    let holders = 0
    const onHold = (event: Event): void => {
      holders = Math.max(0, holders + ((event as CustomEvent<boolean>).detail ? 1 : -1))
      const was = held
      held = holders > 0
      trail(`music ${kind}: ${(event as CustomEvent<boolean>).detail ? 'held' : 'let go'} (holders ${holders})`)
      if (held && !was) fadeTo(0, () => el.pause(), HOLD_FADE_MS)
      else if (!held && was) start()
    }
    load()
    // Report a problem's snapshot: why it is or isn't sounding. The song only as its kind.
    const stopDiagnostics = registerDiagnostics(`music.${kind}`, () => {
      const file = files[playlist.indexOf(el.src)] ?? null
      return {
        sounding: !el.paused,
        track: file === null ? null : file.startsWith('builtin:') ? file : file.startsWith('media:') ? '(from a media server)' : '(your own)',
        tracks: playlist.length,
        shuffle: random,
        volume: Number(el.volume.toFixed(2)),
        target: Number(target.current.toFixed(2)),
        introOver,
        held,
        holders,
        soundOff: isSoundOff(),
        front: isFront(),
        failedToPlay: failed !== '',
        readyState: el.readyState,
        networkState: el.networkState,
        mediaError: el.error?.code ?? null,
        seconds: Math.round(el.currentTime)
      }
    })
    // pistonTV on screen again (or gone behind a game or app).
    const stopFront = onFrontChange((front) => (front ? start() : onBlur()))
    // Should be sounding but isn't: started again.
    const watch = setInterval(() => {
      if (el.paused) start()
    }, WATCH_MS)
    // Waking from sleep: the sound output may have gone with it; paused, then the watch starts it afresh.
    const stopResume = window.steamtv.onResume(() => {
      trail(`music ${kind}: woke from sleep${el.paused ? '' : ', restarting'}`)
      if (!el.paused) el.pause()
    })
    el.addEventListener('ended', onEnded)
    window.addEventListener(MUSIC_CHANGED_EVENT, load)
    window.addEventListener(MUSIC_HOLD_EVENT, onHold)
    window.addEventListener(SOUND_TOGGLED_EVENT, onSoundToggled)
    return () => {
      window.removeEventListener(SOUND_HOLD_EVENT, onSoundHold)
      window.removeEventListener(MUSIC_HOLD_EVENT, onHold)
      window.removeEventListener(SOUND_TOGGLED_EVENT, onSoundToggled)
      clearInterval(fade)
      el.removeEventListener('ended', onEnded)
      window.removeEventListener(MUSIC_CHANGED_EVENT, load)
      stopFront()
      stopResume()
      stopDiagnostics()
      clearInterval(watch)
    }
  }, [kind])

  return <audio ref={audio} preload="auto" />
}
