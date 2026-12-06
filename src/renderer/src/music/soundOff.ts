import { toast } from '../components/Toast'

// Sound off (both sticks clicked in, unless moved in Settings → Controller) turns pistonTV's
// sound off: music and ambience fade out, and whatever else is playing (a song or video in
// Files, a preview) stops. Again, and music and ambience come back. Until then, nothing starts
// them (coming back from a game).

/** Fired after sound off is turned on or off. The player and the ambience layer listen. */
export const SOUND_TOGGLED_EVENT = 'steamtv:sound-toggled'

let soundOff = false

export function isSoundOff(): boolean {
  return soundOff
}

export function toggleSoundOff(): void {
  soundOff = !soundOff
  if (soundOff) {
    // Everything with its own sound in the page; a backdrop's video is muted, and stays playing.
    for (const media of document.querySelectorAll<HTMLMediaElement>('audio, video')) if (!media.muted) media.pause()
  }
  toast(soundOff ? 'Sound off. Do the same again to turn it back on' : 'Sound on')
  window.dispatchEvent(new Event(SOUND_TOGGLED_EVENT))
}
