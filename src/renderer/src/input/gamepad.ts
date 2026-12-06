import { toggleMusicBar } from './songs'
import { activate, back, controlsGuide, favorite, gameMenu, move, openSettings, playlist, sideBar, switchTab, toggleSound, voiceSearch, type Direction } from './focus'
import { keepAwake, noteActivity, noteInput } from './idle'
import { ASSIGNABLE_BUTTONS, comboButtons, CONTROL_ACTIONS, CONTROL_COMBOS, DEFAULT_COMBOS, DEFAULT_CONTROLS, type Combos, type ControlAction, type ControlCombo, type Controls } from '../../../shared/controls'
import { registerDiagnostics } from '../diagnostics'
import { OPEN_BUG_REPORT_EVENT } from '../components/BugReportDialog'

/** Settings fires this after the buttons change. */
export const CONTROLS_CHANGED_EVENT = 'steamtv:controls-changed'

// Standard-mapping D-pad indices; every other button goes through `controls`.
const DPAD: Record<Direction, number> = { up: 12, down: 13, left: 14, right: 15 }

const STICK_THRESHOLD = 0.6
/** A stick counts once it has been seen this close to centre; until then it may be a trigger or a motion sensor. */
const STICK_REST_MAX = 0.3
const REPEAT_DELAY = 400
const REPEAT_INTERVAL = 130

let paused = false
let blurred = false
let steamAway = false
/** Holds the screensaver off while Steam's menu is over pistonTV. */
const STEAM_MENU = {}
let controls: Controls = DEFAULT_CONTROLS
/** Waiting for "press a button" in Settings: called with the next button pressed, or null if cancelled. */
let capture: {
  onButton: (button: number | null) => void
  /** Waiting for two buttons together (a two-button press), rather than one. */
  onPair?: (pair: [number, number] | null) => void
  until: number
  released: boolean
  /** The pair so far, in the order they went down. */
  order: number[]
} | null = null
const CAPTURE_TIMEOUT_MS = 6000
let held: Direction | null = null
let nextRepeat = 0
let anyDown = false

/**
 * What each action does, once per press (it acts again only after being let go). A new
 * hotkey is an action in shared/controls.ts plus a line here.
 */
export const ON_PRESS: Partial<Record<ControlAction, () => void>> = {
  select: activate,
  back,
  favorite,
  playlist,
  sideBar,
  controlsGuide,
  settings: openSettings,
  gameMenu,
  voiceSearch,
  musicBar: () => {
    window.steamtv.logInput('music controls (controller)')
    toggleMusicBar()
  },
  previousTab: () => switchTab(-1),
  nextTab: () => switchTab(1)
}
/**
 * The two-button presses (Settings → Controller): sound off or on (both buttons pressed),
 * Report a problem (held a second), and closing a game or app (held; main watches that one,
 * as it works over games too). An action on a button that's part of one happens when the
 * button's let go, not pressed, and not at all if a two-button press went down meanwhile, so
 * pressing a pair doesn't also do what each button does alone.
 */
let combos: Combos = DEFAULT_COMBOS
const COMBO_HOLD_MS = 1000
/** Actions on a combo's button, pressed and waiting for their release. */
const releaseWaiting = new Set<ControlAction>()
/** Combos whose two buttons are both down, since when; and the held ones that have acted already. */
const comboSince = new Map<ControlCombo, number>()
const comboDone = new Set<ControlCombo>()
/** Actions whose buttons were held last time round, to tell a new press. */
let actionsDown = new Set<ControlAction>()

// Report a problem's snapshot: whether the controller is being listened to, and why not.
registerDiagnostics('controller', () => ({
  paused,
  windowBlurred: blurred,
  steamMenuOpen: steamAway,
  waitingForRelease: waitForRelease,
  capturingAButton: !!capture,
  controllers: navigator.getGamepads().filter((p): p is Gamepad => !!p?.connected).map((p) => `${p.id} (${p.mapping || 'no mapping'})`)
}))
// After a pause, and at startup, ignore the pad until everything is released, so
// the press that closed a game (or anything already held) doesn't act here.
let waitForRelease = true
/** Pads report junk as they connect (the Flydigi shows A held): ignore everything this long after. */
const CONNECT_SETTLE_MS = 500
let settleUntil = 0
// Pads whose first two axes have been seen near centre at least once.
const usableSticks = new Set<string>()

/** Stops reading the pad while a game has it. */
export function setGamepadPaused(value: boolean): void {
  paused = value
  held = null
  if (!value) waitForRelease = true
}

/**
 * Pads to read: connected ones with the standard layout. Others (motion-sensor
 * devices, unknown layouts) have buttons and axes at indices that mean something
 * else, and can look like a stick held to one side.
 */
function pads(): Gamepad[] {
  return navigator.getGamepads().filter((pad): pad is Gamepad => !!pad && pad.connected && pad.mapping === 'standard')
}

function readDirection(pad: Gamepad): Direction | null {
  for (const direction of Object.keys(DPAD) as Direction[]) {
    if (pad.buttons[DPAD[direction]]?.pressed) return direction
  }
  // The sticks are someone else's (the web browser's cursor): only the D-pad moves.
  if (stickHook) return null
  const key = `${pad.index}:${pad.id}`
  if (!usableSticks.has(key)) {
    if (!pad.axes.slice(0, 2).every((v) => Math.abs(v) <= STICK_REST_MAX)) return null
    usableSticks.add(key)
  }
  const [x = 0, y = 0] = pad.axes
  if (Math.abs(x) < STICK_THRESHOLD && Math.abs(y) < STICK_THRESHOLD) return null
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'down' : 'up'
}

/** One line describing what each pad reports, for the input log. */
function describePads(): string {
  return navigator
    .getGamepads()
    .filter((pad): pad is Gamepad => !!pad)
    .map((pad) => {
      const axes = pad.axes.map((v) => v.toFixed(2)).join(',')
      const pressed = pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])).join(',')
      return `[${pad.index} "${pad.id}" ${pad.mapping || 'no-mapping'}${pad.connected ? '' : ' DISCONNECTED'} axes=${axes} pressed=${pressed}]`
    })
    .join(' ')
}

/**
 * While set (the web browser), the sticks are its own: each frame it gets the axes of the
 * first pad whose sticks have been seen at rest ([left x, left y, right x, right y]) and the
 * milliseconds since the last frame, and the left stick no longer moves the cursor.
 */
let stickHook: ((axes: readonly number[], dt: number) => void) | null = null
let lastStickAt = 0

export function hookSticks(hook: (axes: readonly number[], dt: number) => void): () => void {
  stickHook = hook
  lastStickAt = 0
  return () => {
    if (stickHook === hook) stickHook = null
  }
}

/** Gives the sticks to the hook; true if one was off centre (that's activity). */
function offerSticks(now: number): boolean {
  const dt = lastStickAt ? Math.min(now - lastStickAt, 100) : 16
  lastStickAt = now
  if (!stickHook) return false
  for (const pad of pads()) {
    const key = `${pad.index}:${pad.id}`
    if (!usableSticks.has(key)) {
      if (!pad.axes.slice(0, 2).every((v) => Math.abs(v) <= STICK_REST_MAX)) continue
      usableSticks.add(key)
    }
    stickHook(pad.axes, dt)
    return pad.axes.slice(0, 4).some((v) => Math.abs(v) > STICK_REST_MAX)
  }
  return false
}

/** Buttons a hook has taken: their usual actions wait until they're let go. */
const hooked = new Set<number>()
let buttonHook: ((button: number) => boolean) | null = null
/** Buttons held last time round, to tell a new press. */
let heldButtons = new Set<number>()

/**
 * While the hook is set (the on-screen keyboard), each newly pressed button (standard index)
 * goes to it first; one it returns true for doesn't also do its usual thing. Select and Back
 * (wherever they're assigned) aren't offered: they always choose and close.
 */
export function hookButtons(hook: (button: number) => boolean): () => void {
  buttonHook = hook
  return () => {
    if (buttonHook === hook) buttonHook = null
  }
}

function offerButtons(): void {
  const now = new Set<number>()
  for (const pad of pads()) pad.buttons.forEach((b, i) => b.pressed && now.add(i))
  for (const button of hooked) if (!now.has(button)) hooked.delete(button)
  for (const button of now) {
    if (heldButtons.has(button) || button === controls.select || button === controls.back || !buttonHook) continue
    if (buttonHook(button)) hooked.add(button)
  }
  heldButtons = now
}

function poll(now: number): void {
  requestAnimationFrame(poll)
  if (paused || now < settleUntil) return

  let direction: Direction | null = null
  if (capture) return pollCapture(now)
  offerButtons()
  // A stick in use by its hook keeps the screen awake, as any other input does.
  if (offerSticks(now)) noteActivity()

  // Whether an action's button is held: the one place that knows how an action maps to buttons
  // (so a combination, when there are some, is checked here).
  const down = (pad: Gamepad, action: ControlAction): boolean => !hooked.has(controls[action]) && !!pad.buttons[controls[action]]?.pressed
  const pressed = new Set<ControlAction>()
  for (const pad of pads()) {
    direction ??= readDirection(pad)
    for (const { id } of CONTROL_ACTIONS) if (down(pad, id)) pressed.add(id)
  }

  if (waitForRelease) {
    if (direction || pressed.size) return
    waitForRelease = false
    // What was down before doesn't count as let go now.
    actionsDown = new Set()
    releaseWaiting.clear()
    comboSince.clear()
    comboDone.clear()
  }

  // Any button at all counts as activity; one that wakes the screensaver does nothing else.
  const anyInput = !!direction || pads().some((pad) => pad.buttons.some((b) => b.pressed))
  const newPress = anyInput && !anyDown
  anyDown = anyInput
  if (newPress && !direction) window.steamtv.logInput(`gamepad press: ${describePads()}`)
  if (anyInput && noteInput(newPress, direction)) {
    held = null
    waitForRelease = true
    return
  }

  if (direction !== held) {
    held = direction
    if (direction) {
      window.steamtv.logInput(`gamepad ${direction}: ${describePads()}`)
      move(direction, 'gamepad')
      nextRepeat = now + REPEAT_DELAY
    }
  } else if (direction && now >= nextRepeat) {
    move(direction, 'gamepad')
    nextRepeat = now + REPEAT_INTERVAL
  }

  const wasDown = actionsDown
  actionsDown = pressed
  const buttonDown = (button: number): boolean => pads().some((pad) => !hooked.has(button) && !!pad.buttons[button]?.pressed)
  const onCombo = comboButtons(combos)
  const comboActive = comboSince.size > 0
  for (const { id } of CONTROL_ACTIONS) {
    if (!onCombo.has(controls[id])) {
      if (pressed.has(id) && !wasDown.has(id)) ON_PRESS[id]?.()
    } else if (pressed.has(id) && !wasDown.has(id)) {
      if (!comboActive) releaseWaiting.add(id)
    } else if (!pressed.has(id) && releaseWaiting.delete(id)) {
      ON_PRESS[id]?.()
    }
  }
  for (const { id, hold } of CONTROL_COMBOS) {
    const [a, b] = combos[id]
    if (!buttonDown(a) || !buttonDown(b)) {
      comboSince.delete(id)
      comboDone.delete(id)
      continue
    }
    if (!comboSince.has(id)) {
      comboSince.set(id, now)
      // Letting go of the two afterwards mustn't also do their own actions.
      for (const { id: action } of CONTROL_ACTIONS) if (controls[action] === a || controls[action] === b) releaseWaiting.delete(action)
    }
    if (comboDone.has(id) || (hold && now - comboSince.get(id)! < COMBO_HOLD_MS)) continue
    comboDone.add(id)
    COMBO_ACTS[id]()
  }
}

/** What each two-button press does here (closing is main's: it watches over games too). */
export const COMBO_ACTS: Record<ControlCombo, () => void> = {
  closeApp: () => undefined,
  soundOff: () => toggleSound(),
  report: () => {
    window.steamtv.logInput('report: opened with its two-button press')
    window.dispatchEvent(new CustomEvent(OPEN_BUG_REPORT_EVENT, { detail: document.activeElement instanceof HTMLElement ? document.activeElement : null }))
  }
}

/**
 * Settings' "press a button": once everything is let go (the A that chose the row),
 * the next assignable button pressed is reported. The D-pad, or nothing for a few
 * seconds, cancels with null.
 */
export function captureButton(onButton: (button: number | null) => void): void {
  capture?.onButton(null)
  capture = { onButton, until: performance.now() + CAPTURE_TIMEOUT_MS, released: false, order: [] }
}

/** Keeps a capture waiting while the keyboard is choosing the button instead (it'd time out mid-choice). */
export function extendCapture(): void {
  if (capture) capture.until = performance.now() + COMBO_CAPTURE_TIMEOUT_MS
}

export function cancelCapture(): void {
  finishCapture(null)
}

function finishCapture(button: number | null, pair: [number, number] | null = null): void {
  const done = capture
  capture = null
  // The press that was captured must not also act once normal reading resumes.
  waitForRelease = true
  held = null
  if (done?.onPair) done.onPair(pair)
  else done?.onButton(button)
}

function pollCapture(now: number): void {
  if (now > capture!.until) return finishCapture(null)
  const all = pads()
  const anyHeld = all.some((pad) => pad.buttons.some((b) => b.pressed))
  if (!capture!.released) {
    if (!anyHeld) capture!.released = true
    return
  }
  if (all.some((pad) => Object.values(DPAD).some((i) => pad.buttons[i]?.pressed))) return finishCapture(null)
  if (capture!.onPair) {
    // Two held together: the order they went down in. One let go before the other came is dropped.
    const down = ASSIGNABLE_BUTTONS.filter((i) => all.some((pad) => pad.buttons[i]?.pressed))
    capture!.order = [...capture!.order.filter((b) => down.includes(b)), ...down.filter((b) => !capture!.order.includes(b))]
    if (capture!.order.length >= 2) return finishCapture(null, [capture!.order[0], capture!.order[1]])
    return
  }
  for (const pad of all) {
    const button = ASSIGNABLE_BUTTONS.find((i) => pad.buttons[i]?.pressed)
    if (button !== undefined) return finishCapture(button)
  }
}

/**
 * Settings' "press two buttons": once everything is let go, the first two assignable buttons
 * held down together are reported, in the order they went down. The D-pad, or nothing for a
 * while, cancels with null.
 */
export function captureCombo(onPair: (pair: [number, number] | null) => void): void {
  cancelCapture()
  capture = { onButton: () => undefined, onPair, until: performance.now() + COMBO_CAPTURE_TIMEOUT_MS, released: false, order: [] }
}
const COMBO_CAPTURE_TIMEOUT_MS = 8000

function loadControls(): void {
  window.steamtv.getSettings().then((s) => {
    controls = s.controls
    combos = s.combos ?? DEFAULT_COMBOS
  })
}

export function startGamepad(): void {
  loadControls()
  window.addEventListener(CONTROLS_CHANGED_EVENT, loadControls)
  // A launched game takes the window focus; the pad is the game's until we get it back.
  window.addEventListener('blur', () => {
    // Focus going into a web page inside pistonTV (the browser's <webview>) isn't the window
    // losing it: once it has moved, the page still has it, or the webview has.
    setTimeout(() => {
      if (document.hasFocus() || document.activeElement?.tagName === 'WEBVIEW') {
        window.steamtv.logInput('focus went into a web page (still ours)')
        return
      }
      window.steamtv.logInput('window lost focus')
      noteActivity()
      blurred = true
      setGamepadPaused(true)
    })
  })
  window.addEventListener('focus', () => {
    window.steamtv.logInput('window focused')
    noteActivity()
    blurred = false
    setGamepadPaused(steamAway)
  })
  // Steam's menu over us: the window keeps its focus, so this is the only sign. Coming
  // back, the A that closed the menu is still held and must not act here too.
  window.steamtv.onSteamFocus((away) => {
    noteActivity()
    // The screensaver doesn't start under Steam's menu either.
    keepAwake(STEAM_MENU, away)
    steamAway = away
    setGamepadPaused(away || blurred)
  })
  window.addEventListener('gamepadconnected', (event) => {
    window.steamtv.logInput(`connected ${event.gamepad.index} "${event.gamepad.id}" ${event.gamepad.mapping || 'no-mapping'}`)
    noteActivity()
    // Switching a controller on must not also press whatever it reports first.
    settleUntil = performance.now() + CONNECT_SETTLE_MS
    waitForRelease = true
  })
  window.addEventListener('gamepaddisconnected', (event) => {
    window.steamtv.logInput(`disconnected ${event.gamepad.index} "${event.gamepad.id}"`)
    noteActivity()
    usableSticks.delete(`${event.gamepad.index}:${event.gamepad.id}`)
  })
  requestAnimationFrame(poll)
}
