import { current, next, playerState, previous } from '../music/player'
import { toast } from '../components/Toast'

// Next and previous song, from a controller button or a remote's key: whatever you hear
// (background music or what you picked: one player).

export function nextSong(): void {
  if (!nothing()) void next().then(announce)
}

export function previousSong(): void {
  if (nothing()) return
  previous()
  announce()
}

function nothing(): boolean {
  if (playerState().at >= 0) return false
  toast('No music playing')
  return true
}

function announce(): void {
  const now = current()
  if (now) toast(`♪ ${now.title}`)
}

/** The music controls under the top bar: opened (the cursor onto Next) or closed. The bar listens. */
export const MUSIC_BAR_EVENT = 'steamtv:music-bar'

/** R3 by default (Settings → Controller): the music controls under the bar, or away again. */
export function toggleMusicBar(): void {
  if (!nothing()) window.dispatchEvent(new Event(MUSIC_BAR_EVENT))
}
