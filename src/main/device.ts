import { readFileSync } from 'node:fs'

/** Valve's names for the Steam Deck's boards (DMI product_name): the LCD model, the OLED. */
const DECK_BOARDS = new Set(['Jupiter', 'Galileo'])

/**
 * Whether pistonTV runs on a Steam Deck (its hardware's own name, read once), so Steam's console is the Deck there
 * and a Steam Machine elsewhere. STEAMTV_DEVICE=deck or =desktop decides instead, for trying either.
 */
export function isSteamDeck(): boolean {
  const forced = process.env.STEAMTV_DEVICE
  if (forced) return forced === 'deck'
  try {
    return DECK_BOARDS.has(readFileSync('/sys/class/dmi/id/product_name', 'utf8').trim())
  } catch {
    return false
  }
}
