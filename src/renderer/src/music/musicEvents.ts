// Events about music's settings, in a module of their own: the player and the ambience layer
// both listen, and neither imports the other.

/** Settings fires this after changing what background music or ambience plays, or a volume. */
export const MUSIC_CHANGED_EVENT = 'steamtv:music-changed'
