import { back, move, openSettings, toggleSound, voiceSearch, type Direction } from './focus'
import { COMBO_ACTS, CONTROLS_CHANGED_EVENT, ON_PRESS } from './gamepad'
import { DEFAULT_KEYS, targetForKey, type KeyBinds } from '../../../shared/controls'
import { nextSong, previousSong } from './songs'
import { CLAUDE_EVENT } from '../components/ClaudeApp'
import { TRANSLATOR_EVENT } from '../components/TranslatorApp'
import { BROWSER_EVENT } from '../components/BrowserApp'
import { TERMINAL_EVENT } from '../components/TerminalApp'
import { SCREENSAVER_EVENT } from '../components/Screensaver'
import { noteInput } from './idle'

/**
 * Function keys for a remote's spare buttons (the Sofabaton app sends any of them): what a
 * controller does with a button or a pair, and the built-in apps. F-keys, as they type nothing
 * in text boxes, and Steam leaves them alone (unlike Mute and the media keys).
 */
const REMOTE_KEYS: Record<string, { what: string; act: () => void }> = {
  F3: { what: 'sound off/on', act: toggleSound },
  F4: { what: 'previous song', act: previousSong },
  F5: { what: 'next song', act: nextSong },
  F6: { what: 'Claude', act: () => openApp(CLAUDE_EVENT) },
  F7: { what: 'translator', act: () => openApp(TRANSLATOR_EVENT) },
  F8: { what: 'Settings', act: openSettings },
  F9: { what: 'voice search', act: voiceSearch },
  F10: { what: 'web browser', act: () => openApp(BROWSER_EVENT) },
  F11: { what: 'terminal', act: () => openApp(TERMINAL_EVENT) }
}

/** Opens a built-in app as its tile does, coming back to what had the cursor. Not over one already open (Claude and the translator are .claude-app). */
function openApp(name: string): void {
  if (document.querySelector('.claude-app, .browser-app, .terminal-app')) return
  const from = document.activeElement instanceof HTMLElement ? document.activeElement : document.body
  window.dispatchEvent(new CustomEvent(name, { detail: from }))
}

const DIRECTIONS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right'
}

const REPEAT_DELAY = 400
const REPEAT_INTERVAL = 130
/**
 * Holding a direction repeats for at most this long. The system's own key repeat
 * is ignored: if a key-up is lost (a device switched off mid-press), it repeats
 * forever with nothing touching the remote.
 */
const MAX_REPEAT = 4000

let held: { key: string; since: number } | null = null
/** Settings → Controller's keyboard column. */
let keys: KeyBinds = DEFAULT_KEYS

function loadKeys(): void {
  window.steamtv.getSettings().then((s) => (keys = s.keys ?? DEFAULT_KEYS))
}
let timer: ReturnType<typeof setTimeout> | undefined

function stop(): void {
  held = null
  clearTimeout(timer)
}

function repeat(key: string, direction: Direction, delay: number): void {
  timer = setTimeout(() => {
    if (held?.key !== key || performance.now() - held.since > MAX_REPEAT) return stop()
    move(direction, 'keyboard')
    repeat(key, direction, REPEAT_INTERVAL)
  }, delay)
}

export function startKeyboard(): void {
  loadKeys()
  window.addEventListener(CONTROLS_CHANGED_EVENT, loadKeys)
  // First, before any other key handler: a key that wakes the screensaver does nothing else.
  window.addEventListener(
    'keydown',
    (event) => {
      if (!noteInput(!event.repeat, DIRECTIONS[event.key])) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true
  )
  window.addEventListener('keydown', (event) => {
    // In a text box the keys edit the text; only up/down still move between rows.
    if (event.target instanceof HTMLInputElement && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    const direction = DIRECTIONS[event.key]
    if (direction) {
      event.preventDefault()
      if (event.repeat) return
      stop()
      held = { key: event.key, since: performance.now() }
      move(direction, 'keyboard')
      repeat(event.key, direction, REPEAT_DELAY)
    } else if (event.key === 'Backspace' || event.key === 'BrowserBack') {
      // The remote's Back, whatever Back's key is.
      event.preventDefault()
      if (!event.repeat) back()
    } else if (event.key === 'F2') {
      // A remote's Guide button (mapped to F2): the screensaver now, as Settings' Test does.
      event.preventDefault()
      if (!event.repeat) {
        window.steamtv.logInput('screensaver key')
        window.dispatchEvent(new CustomEvent(SCREENSAVER_EVENT, { detail: 'preview' }))
      }
    } else if (REMOTE_KEYS[event.key]) {
      event.preventDefault()
      if (!event.repeat) {
        window.steamtv.logInput(`key ${event.key}: ${REMOTE_KEYS[event.key].what}`)
        REMOTE_KEYS[event.key].act()
      }
    } else if (event.key === 'Props') {
      // Remotes' Menu buttons send the HID "Menu" key (Props), which the main process reads
      // instead: tapped it's voice search, held it's Settings.
      event.preventDefault()
    } else {
      // Everything else is Settings → Controller's keyboard column.
      const target = targetForKey(keys, event.key)
      if (!target) return
      event.preventDefault()
      if (event.repeat) return
      window.steamtv.logInput(`key ${event.key} (code ${event.code}): ${target}`)
      if (target === 'soundOff' || target === 'report') COMBO_ACTS[target]()
      else ON_PRESS[target]?.()
    }
  })
  window.addEventListener('keyup', (event) => {
    if (event.key === held?.key) stop()
  })
  window.addEventListener('blur', stop)
}
