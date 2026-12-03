import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ASSIGNABLE_BUTTONS,
  assignButton,
  assignKey,
  buttonName,
  comboHolder,
  CONTROL_ACTIONS,
  CONTROL_COMBOS,
  DEFAULT_COMBOS,
  DEFAULT_CONTROLS,
  DEFAULT_KEYS,
  holderOf,
  KEY_TARGETS,
  keyHolder,
  keyName,
  normalizeKey,
  RESERVED_KEYS,
  type Combos,
  type ControlAction,
  type ControlCombo,
  type Controls,
  type KeyBinds,
  type KeyTarget
} from '../../../shared/controls'
import { cancelCapture, captureButton, captureCombo, CONTROLS_CHANGED_EVENT, extendCapture } from '../input/gamepad'
import { ButtonIcon, useControllerFamily } from './ButtonIcon'
import { toast } from './Toast'

type Target = ControlAction | ControlCombo
/** What's waiting for a choice: a row's controller button(s), or its keyboard key. */
type Waiting = { id: Target; on: 'pad' | 'key' }

const KEY_WAIT_MS = 8000
const targetName = (id: Target): string => (CONTROL_ACTIONS.find((a) => a.id === id) ?? CONTROL_COMBOS.find((c) => c.id === id))!.name
const hasKey = (id: Target): id is KeyTarget => (KEY_TARGETS as string[]).includes(id)

/**
 * Settings → Controller → Controls: a row per action with two columns, its controller button
 * and its keyboard key. Choosing the controller cell waits for the next button pressed (or,
 * with no controller to hand, ← → and Enter choose one); a button another action had is
 * swapped. Choosing the keyboard cell waits for the next key; Delete clears it, an arrow
 * cancels. Taken keys swap too.
 */
export function ControlsSettings({
  controls,
  combos,
  keys,
  onChange,
  onCombosChange,
  onKeysChange
}: {
  controls: Controls
  combos: Combos
  keys: KeyBinds
  onChange: (controls: Controls) => void
  onCombosChange: (combos: Combos) => void
  onKeysChange: (keys: KeyBinds) => void
}) {
  const [waiting, setWaiting] = useState<Waiting | null>(null)
  /** The keyboard's choice of controller button while waiting: the button showing, and a two-button press's first, once set. */
  const [picking, setPicking] = useState<{ button: number; first?: number } | null>(null)
  const pickingRef = useRef(picking)
  pickingRef.current = picking
  const family = useControllerFamily()

  const announce = (): void => void window.dispatchEvent(new Event(CONTROLS_CHANGED_EVENT))
  const save = (next: Controls): void => {
    onChange(next)
    window.steamtv.setControls(next).then(announce)
  }
  const saveCombos = (next: Combos): void => {
    onCombosChange(next)
    window.steamtv.setCombos(next).then(announce)
  }
  const saveKeys = (next: KeyBinds): void => {
    onKeysChange(next)
    window.steamtv.setKeys(next).then(announce)
  }
  const pairName = (pair: [number, number]): string => pair.map((b) => buttonName(b, family)).join(' + ')

  // A two-button press: the next two buttons held together. A pair another one has is refused (they'd both go off).
  const applyPair = (combo: ControlCombo, pair: [number, number]): void => {
    const holder = CONTROL_COMBOS.find((c) => c.id === comboHolder(combos, combo, pair))
    if (holder) return toast(`${pairName(pair)} is already ${holder.name}`)
    saveCombos({ ...combos, [combo]: pair })
    toast(`${targetName(combo)}: ${pairName(pair)}`)
  }
  const applyButton = (action: ControlAction, button: number): void => {
    if (button === controls[action]) return
    const holder = CONTROL_ACTIONS.find((a) => a.id === holderOf(controls, action, button))
    save(assignButton(controls, action, button))
    if (holder) toast(`${holder.name} moved to ${buttonName(controls[action], family)}`)
  }
  const applyKey = (target: KeyTarget, key: string): void => {
    if (key === keys[target]) return
    const holder = keyHolder(keys, target, key)
    saveKeys(assignKey(keys, target, key))
    if (!key) toast(`${targetName(target)}: no key`)
    else if (holder) toast(keys[target] ? `${targetName(holder)} moved to ${keyName(keys[target])}` : `${keyName(key)} taken from ${targetName(holder)}`)
  }

  const listenPad = (id: Target): void => {
    setWaiting({ id, on: 'pad' })
    setPicking(null)
    const done = (): void => {
      setWaiting(null)
      setPicking(null)
    }
    if (CONTROL_COMBOS.some((c) => c.id === id)) {
      captureCombo((pair) => {
        done()
        if (pair) applyPair(id as ControlCombo, pair)
      })
    } else {
      captureButton((button) => {
        done()
        if (button !== null) applyButton(id as ControlAction, button)
      })
    }
  }
  const listenKey = (id: KeyTarget): void => {
    cancelCapture()
    setPicking(null)
    setWaiting({ id, on: 'key' })
  }

  // Waiting for a controller button, the keyboard can choose it instead: ← → choose, Enter (or
  // Select's key) sets, anything else (Esc, ↑ ↓) cancels. A controller button still works meanwhile.
  useEffect(() => {
    if (waiting?.on !== 'pad') return
    const id = waiting.id
    const combo = CONTROL_COMBOS.find((c) => c.id === id)
    const onKey = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const pick = pickingRef.current
      const confirm = event.key === 'Enter' || normalizeKey(event.key) === keys.select
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        extendCapture()
        const skip = pick?.first
        const choices = ASSIGNABLE_BUTTONS.filter((b) => b !== skip)
        const from = pick?.button ?? (combo ? combos[combo.id][skip === undefined ? 0 : 1] : controls[id as ControlAction])
        const at = Math.max(0, choices.indexOf(from))
        const step = pick ? (event.key === 'ArrowRight' ? 1 : -1) : 0
        setPicking({ ...pick, button: choices[(at + step + choices.length) % choices.length] })
      } else if (confirm && pick) {
        extendCapture()
        if (combo && pick.first === undefined) {
          const second = combos[combo.id][1] !== pick.button ? combos[combo.id][1] : ASSIGNABLE_BUTTONS.find((b) => b !== pick.button)!
          setPicking({ first: pick.button, button: second })
          return
        }
        setWaiting(null)
        setPicking(null)
        // Ends the controller's wait quietly (its callback is told null and does nothing).
        cancelCapture()
        if (combo) applyPair(combo.id, [pick.first!, pick.button])
        else applyButton(id as ControlAction, pick.button)
      } else if (!confirm) {
        cancelCapture()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [waiting, controls, combos, keys, family])

  // Waiting for a key: the next one pressed is it. Delete clears, an arrow cancels, the remote's
  // keys are refused. A while with nothing pressed cancels too.
  useEffect(() => {
    if (waiting?.on !== 'key' || !hasKey(waiting.id)) return
    const id = waiting.id
    const timer = setTimeout(() => setWaiting(null), KEY_WAIT_MS)
    const onKey = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      const key = normalizeKey(event.key)
      if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(key)) return
      if (key.startsWith('Arrow')) return setWaiting(null)
      if (key === 'Delete') {
        setWaiting(null)
        return applyKey(id, '')
      }
      if (RESERVED_KEYS.has(key)) return toast(`${keyName(key)} is kept for the remote`)
      setWaiting(null)
      applyKey(id, key)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [waiting, keys])
  useEffect(() => () => cancelCapture(), [])

  const isDefault =
    CONTROL_ACTIONS.every((a) => controls[a.id] === DEFAULT_CONTROLS[a.id]) &&
    CONTROL_COMBOS.every((c) => combos[c.id].join() === DEFAULT_COMBOS[c.id].join()) &&
    KEY_TARGETS.every((id) => keys[id] === DEFAULT_KEYS[id])

  const waitingFor = (id: Target, on: Waiting['on']): boolean => waiting?.id === id && waiting.on === on

  const padCell = (id: Target, label: string, shown: ReactNode, prompt: string, pickedPrompt: (first: boolean) => string): ReactNode => {
    const isWaiting = waitingFor(id, 'pad')
    const isCombo = CONTROL_COMBOS.some((c) => c.id === id)
    return (
      <button
        className={`control-cell${isWaiting ? ' waiting' : ''}`}
        tabIndex={-1}
        aria-label={`${targetName(id)}, controller: ${label}`}
        data-focusable=""
        data-select-sound="move"
        onClick={() => listenPad(id)}
      >
        {isWaiting ? (
          picking ? (
            <>
              <span className="control-cell-prompt">{pickedPrompt(picking.first === undefined)}</span>
              {isCombo && picking.first !== undefined && (
                <>
                  <ButtonIcon button={picking.first} family={family} />
                  <span className="controls-guide-plus">+</span>
                </>
              )}
              <ButtonIcon button={picking.button} family={family} />
            </>
          ) : (
            <span className="control-cell-prompt">{prompt}</span>
          )
        ) : (
          shown
        )}
      </button>
    )
  }

  const keyCell = (id: Target): ReactNode => {
    if (!hasKey(id)) {
      return (
        <span className="control-cell none" title="The game has the keyboard while it’s playing">
          Controller only
        </span>
      )
    }
    const isWaiting = waitingFor(id, 'key')
    return (
      <button
        className={`control-cell${isWaiting ? ' waiting' : ''}`}
        tabIndex={-1}
        aria-label={`${targetName(id)}, keyboard: ${keyName(keys[id]) || 'none'}`}
        data-focusable=""
        data-select-sound="move"
        onClick={() => listenKey(id)}
      >
        {isWaiting ? (
          <span className="control-cell-prompt">Press a key… (Delete for none)</span>
        ) : keys[id] ? (
          <span className="key-cap display">{keyName(keys[id])}</span>
        ) : (
          <span className="control-cell-empty">—</span>
        )}
      </button>
    )
  }

  return (
    <div className="settings-group">
      <h3 className="settings-heading display">Controls</h3>
      <p className="settings-help">
        Choose a button or key, then press the one you want for it. For the two-button presses at the end, hold the two you want together. The D-pad, sticks and arrow keys always move
        around, and a remote’s keys (F2–F9, Back) always work.
      </p>
      <div className="control-columns" aria-hidden="true">
        <span className="control-columns-label display">Controller</span>
        <span className="control-columns-label display">Keyboard</span>
      </div>
      <div className="setting-list" data-focus-memory="settings-controls">
        {CONTROL_ACTIONS.map((a) => (
          <div key={a.id} className="setting-row control-row">
            <span className="control-row-text">
              <span className="setting-name display">{a.name}</span>
              {a.detail && <span className="setting-detail">{a.detail}</span>}
            </span>
            {padCell(
              a.id,
              buttonName(controls[a.id], family),
              <ButtonIcon button={controls[a.id]} family={family} />,
              'Press a button, or ← →',
              () => '← → then Enter'
            )}
            {keyCell(a.id)}
          </div>
        ))}
        {/* Two-button presses: choose one, then hold the two buttons wanted. */}
        {CONTROL_COMBOS.map((c) => (
          <div key={c.id} className="setting-row control-row">
            <span className="control-row-text">
              <span className="setting-name display">{c.name}</span>
              <span className="setting-detail">{c.detail}</span>
            </span>
            {padCell(
              c.id,
              `${combos[c.id].map((b) => buttonName(b, family)).join(' and ')}${c.hold ? ', held' : ''}`,
              <span className="control-combo">
                <ButtonIcon button={combos[c.id][0]} family={family} />
                <span className="controls-guide-plus">+</span>
                <ButtonIcon button={combos[c.id][1]} family={family} />
              </span>,
              'Hold two together, or ← →',
              (first) => (first ? 'First: ← → Enter' : 'Second: ← → Enter')
            )}
            {keyCell(c.id)}
          </div>
        ))}
        {!isDefault && (
          <button
            className="setting-row"
            tabIndex={-1}
            data-focusable=""
            data-select-sound="move"
            onClick={() => {
              save(DEFAULT_CONTROLS)
              saveCombos(DEFAULT_COMBOS)
              saveKeys(DEFAULT_KEYS)
              toast('Controls set back to the defaults')
            }}
          >
            <span className="setting-name display">Reset to defaults</span>
          </button>
        )}
      </div>
    </div>
  )
}
