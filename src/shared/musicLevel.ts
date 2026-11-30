// Music's one volume: background music and the songs you play sound at the same level, set by
// Settings → Music & sounds or Now playing's volume slider. 0–100, on a curve (gain = 2 × level²),
// so the slider's steps sound even. 50 is the old Medium background volume; 100 is twice it again.
// Every song is evened out to the included music's loudness first (loudnessGain).

export const MUSIC_LEVEL_STEP = 5

/** The old background volumes, as levels (the gain they had: Low 0.24, Medium 0.5, High 0.9). */
export const LEVEL_FROM_VOLUME = { low: 35, medium: 50, high: 67 } as const

export const DEFAULT_MUSIC_LEVEL = LEVEL_FROM_VOLUME.medium

/** A level kept to 0–100, whole. */
export function clampLevel(level: number): number {
  return Number.isFinite(level) ? Math.round(Math.min(100, Math.max(0, level))) : DEFAULT_MUSIC_LEVEL
}

/** What a level multiplies an evened-out song by. */
export function levelGain(level: number): number {
  const l = clampLevel(level) / 100
  return 2 * l * l
}

/** The included music's loudness (EBU R128 integrated): every song is evened out to it. */
export const TARGET_LUFS = -16

/** A song's gain against the included music (clamped: no song pushed far up or pushed to nothing). */
export function loudnessGain(lufs: number): number {
  return Math.min(2, Math.max(0.15, 10 ** ((TARGET_LUFS - lufs) / 20)))
}

/** A song not measured yet: about a modern master's (-10 LUFS), until its measurement comes. */
export const UNMEASURED_GAIN = 0.5
