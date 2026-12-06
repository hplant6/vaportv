// What each controller button does in pistonTV. The D-pad and sticks always move;
// everything else can be moved to another button in Settings → Controller, one action to a
// button. (Volume was on the triggers until they became the left bar and the button guide;
// a remote's or keyboard's volume keys still work.)

import type { ControllerFamily } from './controllers'

export type ControlAction =
  | 'select'
  | 'back'
  | 'playlist'
  | 'favorite'
  | 'sideBar'
  | 'controlsGuide'
  | 'settings'
  | 'gameMenu'
  | 'previousTab'
  | 'nextTab'
  | 'voiceSearch'
  | 'musicBar'

/** Action → standard-mapping button index. */
export type Controls = Record<ControlAction, number>

export const CONTROL_ACTIONS: { id: ControlAction; name: string; detail: string }[] = [
  { id: 'select', name: 'Select', detail: 'Open what’s highlighted' },
  { id: 'back', name: 'Back', detail: 'Close, or go back' },
  { id: 'favorite', name: 'Favorite', detail: 'Add or remove a favorite' },
  { id: 'playlist', name: 'Playlist', detail: 'Add a game to a playlist, or take it out' },
  { id: 'gameMenu', name: 'Game options', detail: 'Rename, emulator, art or delete' },
  { id: 'previousTab', name: 'Previous tab', detail: '' },
  { id: 'nextTab', name: 'Next tab', detail: '' },
  { id: 'voiceSearch', name: 'Voice search', detail: 'Say a game or app' },
  { id: 'musicBar', name: 'Music controls', detail: 'The music under the top bar: next, stop, Now playing' },
  { id: 'sideBar', name: 'Left bar', detail: 'Show or hide a tab’s list' },
  { id: 'controlsGuide', name: 'Show the buttons', detail: 'What each button does, along the bottom' },
  { id: 'settings', name: 'Settings', detail: '' }
]

export const DEFAULT_CONTROLS: Controls = {
  select: 0,
  back: 1,
  playlist: 2,
  favorite: 3,
  sideBar: 6,
  controlsGuide: 7,
  settings: 8,
  gameMenu: 9,
  previousTab: 4,
  nextTab: 5,
  voiceSearch: 10,
  musicBar: 11
}

/** Buttons an action can be given: face, shoulders, triggers, Select/Start, stick clicks. Not the D-pad or Home (Steam's). */
export const ASSIGNABLE_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

const BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3']
/** Other makers' names for the same buttons, where they differ. */
const FAMILY_NAMES: Partial<Record<ControllerFamily, string[]>> = {
  ps3: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3'],
  ps4: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
  ps5: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'],
  // Nintendo's letters sit the other way round.
  switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L stick', 'R stick']
}

/** A button's name as `family`'s controllers mark it (Xbox-style by default). */
export function buttonName(index: number, family: ControllerFamily = 'xbox'): string {
  return (FAMILY_NAMES[family] ?? BUTTON_NAMES)[index] ?? `Button ${index}`
}

/** Actions since renamed or replaced: a button saved for the old one goes to the new. */
const RENAMED: Record<string, ControlAction> = {
  // X opened the Artwork window until it became the Playlist button (Artwork is in Game options).
  options: 'playlist',
  // Next song (L3 by default) became the music controls under the bar (R3 by default), Next among them.
  nextSong: 'musicBar'
}

/** The other action on `button`, if there is one. */
export function holderOf(controls: Controls, action: ControlAction, button: number): ControlAction | undefined {
  return CONTROL_ACTIONS.find((a) => a.id !== action && controls[a.id] === button)?.id
}

/** Saved choices over the defaults, ignoring anything unusable. */
export function resolveControls(saved: Partial<Controls> | undefined): Controls {
  const controls = { ...DEFAULT_CONTROLS }
  const unsaved: ControlAction[] = []
  const stored = (saved ?? {}) as Record<string, unknown>
  const savedButton = (id: ControlAction): unknown => {
    if (stored[id] !== undefined) return stored[id]
    const old = Object.keys(RENAMED).find((name) => RENAMED[name] === id)
    return old === undefined ? undefined : stored[old]
  }
  for (const { id } of CONTROL_ACTIONS) {
    const button = savedButton(id)
    if (typeof button === 'number' && ASSIGNABLE_BUTTONS.includes(button)) controls[id] = button
    else unsaved.push(id)
  }
  // An action added since the buttons were saved: its default, unless a saved one took it.
  for (const id of unsaved) {
    const taken = (button: number): boolean => holderOf(controls, id, button) !== undefined
    if (taken(controls[id])) controls[id] = ASSIGNABLE_BUTTONS.find((button) => !taken(button)) ?? controls[id]
  }
  return controls
}

/**
 * Gives `action` the `button`. The action that had that button takes `action`'s old one, so
 * no two share a button and every action keeps one.
 */
export function assignButton(controls: Controls, action: ControlAction, button: number): Controls {
  const next = { ...controls }
  const holder = holderOf(controls, action, button)
  if (holder) next[holder] = controls[action]
  next[action] = button
  return next
}

// ── Two-button presses ──
//
// Three actions take two buttons pressed together: closing the game or app in front (held),
// turning pistonTV's sound off or on, and Report a problem (held). Settings → Controller can
// put each on any two buttons. A button that's part of one acts on letting go rather than on
// pressing, so pressing a pair doesn't also do what each button does alone.

export type ControlCombo = 'closeApp' | 'soundOff' | 'report'

/** Combo → its two standard-mapping buttons. */
export type Combos = Record<ControlCombo, [number, number]>

export const CONTROL_COMBOS: { id: ControlCombo; name: string; detail: string; hold: boolean }[] = [
  { id: 'closeApp', name: 'Close a game or app', detail: 'Hold both while it’s playing', hold: true },
  { id: 'soundOff', name: 'Sound off or on', detail: 'Press both together', hold: false },
  { id: 'report', name: 'Report a problem', detail: 'Hold both for a second, wherever you are', hold: true }
]

export const DEFAULT_COMBOS: Combos = {
  closeApp: [8, 9],
  soundOff: [10, 11],
  report: [11, 7]
}

const samePair = (a: [number, number], b: [number, number]): boolean => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0])

/** Two different buttons an action can be given. */
function validPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value[0] !== value[1] && value.every((b) => ASSIGNABLE_BUTTONS.includes(b as number))
}

/** The saved combos, each checked: one that's missing, broken or the same pair as an earlier one goes back to its default. */
export function resolveCombos(saved: Partial<Record<ControlCombo, unknown>> | undefined): Combos {
  const combos = { ...DEFAULT_COMBOS }
  const taken: [number, number][] = []
  for (const { id } of CONTROL_COMBOS) {
    const value = saved?.[id]
    const pair = validPair(value) && !taken.some((t) => samePair(t, value)) ? ([value[0], value[1]] as [number, number]) : DEFAULT_COMBOS[id]
    combos[id] = pair
    taken.push(pair)
  }
  return combos
}

/** The combo already on this pair of buttons, other than `combo` itself. */
export function comboHolder(combos: Combos, combo: ControlCombo, pair: [number, number]): ControlCombo | undefined {
  return CONTROL_COMBOS.find((c) => c.id !== combo && samePair(combos[c.id], pair))?.id
}

/** Every button that's part of a combo. */
export function comboButtons(combos: Combos): Set<number> {
  return new Set(Object.values(combos).flat())
}

// ── Keyboard keys ──
//
// Each action and two-button press can also have a keyboard key (Settings → Controller's second
// column), or none. One key to one thing: giving a key that's taken swaps, as buttons do. The
// arrows always move; the remote's keys (F2–F9, Backspace) are fixed and not offered, so a
// remote programmed with them keeps working whatever is chosen here. Closing a game is
// controller-only (the game has the keyboard then).

export type KeyTarget = ControlAction | Exclude<ControlCombo, 'closeApp'>

/** Target → its key, as KeyboardEvent.key (letters lowercase), or '' for none. */
export type KeyBinds = Record<KeyTarget, string>

export const KEY_TARGETS: KeyTarget[] = [...CONTROL_ACTIONS.map((a) => a.id), 'soundOff', 'report']

export const DEFAULT_KEYS: KeyBinds = {
  select: 'Enter',
  back: 'Escape',
  favorite: 'f',
  playlist: 'x',
  gameMenu: 'g',
  previousTab: 'PageUp',
  nextTab: 'PageDown',
  voiceSearch: '',
  musicBar: '',
  sideBar: 'l',
  controlsGuide: 'h',
  settings: 'ContextMenu',
  soundOff: '',
  report: ''
}

/** Keys that can't be given: the arrows (they move), Delete (clears while choosing), the remote's, and lone modifiers. */
export const RESERVED_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete',
  'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'Backspace', 'BrowserBack', 'Props',
  'Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'NumLock', 'Fn', 'Dead', 'Unidentified', 'Process'
])

/** A keydown's key as bindings store it: single characters lowercase (so Shift doesn't matter). */
export function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  ContextMenu: 'Menu',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  Enter: 'Enter',
  Tab: 'Tab',
  Insert: 'Ins',
  Home: 'Home',
  End: 'End'
}

/** How a key shows in Settings: "F", "Space", "Page Up"; '' for none. */
export function keyName(key: string): string {
  if (!key) return ''
  return KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)
}

/** Saved keys over the defaults: unusable ones dropped, and a key on two targets kept by the first only. */
export function resolveKeys(saved: Partial<Record<string, unknown>> | undefined): KeyBinds {
  const keys = { ...DEFAULT_KEYS }
  for (const id of KEY_TARGETS) {
    // A key saved for Next song now opens the music controls (Next is among them).
    const value = saved?.[id] ?? (id === 'musicBar' ? saved?.nextSong : undefined)
    if (typeof value === 'string' && (value === '' || !RESERVED_KEYS.has(value))) keys[id] = normalizeKey(value)
  }
  const seen = new Set<string>()
  for (const id of KEY_TARGETS) {
    if (!keys[id]) continue
    if (seen.has(keys[id])) keys[id] = ''
    else seen.add(keys[id])
  }
  return keys
}

/** The other target on `key`, if there is one. */
export function keyHolder(keys: KeyBinds, target: KeyTarget, key: string): KeyTarget | undefined {
  return key ? KEY_TARGETS.find((id) => id !== target && keys[id] === key) : undefined
}

/** Gives `target` the `key` ('' clears it); the target that had it takes `target`'s old key. */
export function assignKey(keys: KeyBinds, target: KeyTarget, key: string): KeyBinds {
  const next = { ...keys }
  const holder = keyHolder(keys, target, key)
  if (holder) next[holder] = keys[target]
  next[target] = key
  return next
}

/** What a pressed key does, if anything. */
export function targetForKey(keys: KeyBinds, key: string): KeyTarget | undefined {
  const k = normalizeKey(key)
  return k ? KEY_TARGETS.find((id) => keys[id] === k) : undefined
}
