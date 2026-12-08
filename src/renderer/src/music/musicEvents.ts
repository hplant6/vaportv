// Events about music's settings, in a module of their own: the player and the ambience layer
// both listen, and neither imports the other.

/** Settings fires this after changing what background music or ambience plays, or a volume. */
export const MUSIC_CHANGED_EVENT = 'steamtv:music-changed'

/** Fired as something needs quiet (detail: true) and as it's done (false): Files or a film playing, voice search listening. The background music and ambience hold (fade out and pause) meanwhile. */
export const MUSIC_HOLD_EVENT = 'steamtv:music-hold'
