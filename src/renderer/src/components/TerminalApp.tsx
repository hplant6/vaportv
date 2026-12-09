import { useCallback, useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { DEFAULT_CONTROLS, type Controls } from '../../../shared/controls'
import { type Direction, focus, OWN_DIRECTION_EVENT, TRAP_TAB_EVENT, useTrapClose } from '../input/focus'
import { hookButtons, hookSticks } from '../input/gamepad'
import { play } from '../input/sounds'
import { ButtonIcon, DpadIcon, useControllerFamily } from './ButtonIcon'
import { OnScreenKeyboard } from './Keyboard'
import { THEME_CHANGED_EVENT } from '../theme'
import { asksForPassword } from '../../../shared/terminalText'

// The Terminal, a built-in app: a shell on the TV (main/terminal.ts runs it), for fixing things
// from the sofa. On a controller: the D-pad is the arrow keys (history, menus in programs), A is
// Enter, X types a line with the on-screen keyboard (a password, hidden, when the shell asks for
// one), Y is Tab, View is Ctrl+C, Menu opens the other keys (Ctrl+D, Esc, …). L1/R1 and the right
// stick scroll back; L2/R2 change the text size. B closes the screen; the shell keeps running.
// A keyboard types straight in (Ctrl+Shift+Q closes).

/** AppTile fires this for the Terminal tile (detail: the tile, to come back to). */
export const TERMINAL_EVENT = 'steamtv:terminal'
/** Fired to close the Terminal screen (the shell keeps running), e.g. once a command it was opened for is done. */
export const TERMINAL_CLOSE_EVENT = 'steamtv:terminal-close'
/** The Terminal screen has closed. */
export const TERMINAL_CLOSED_EVENT = 'steamtv:terminal-closed'

/** A command to type into the shell once the screen opens (openTerminal's). */
let pendingRun: string | null = null

/**
 * Opens the Terminal, coming back to `from` when it closes; with `run`, types that command into the
 * shell and runs it, there for you to watch (onboarding's Install Claude Code).
 */
export function openTerminal(from: HTMLElement, run?: string): void {
  pendingRun = run ?? null
  window.dispatchEvent(new CustomEvent(TERMINAL_EVENT, { detail: from }))
}

/** Standard-mapping buttons the terminal takes (the controller's own). */
const PAD = { x: 2, y: 3, l2: 6, r2: 7, view: 8, menu: 9, r3: 11 } as const
const SIZES = [18, 20, 22, 24, 26, 28, 32, 36]
/** Kept while the screen is closed: the text size chosen. */
let savedSize = 24
const STICK_DEAD = 0.25

const ARROWS: Record<Direction, string> = { up: 'A', down: 'B', right: 'C', left: 'D' }

/** The other keys, from Menu. */
const KEYS: { label: string; send: string; detail?: string }[] = [
  { label: 'Ctrl+C', send: '\x03', detail: 'Stop' },
  { label: 'Ctrl+D', send: '\x04', detail: 'End input / log out' },
  { label: 'Ctrl+Z', send: '\x1a', detail: 'Pause' },
  { label: 'Esc', send: '\x1b' },
  { label: 'Tab', send: '\t' },
  { label: 'Ctrl+L', send: '\x0c', detail: 'Clear' },
  { label: 'Ctrl+R', send: '\x12', detail: 'Search history' },
  { label: 'q', send: 'q', detail: 'Quit (less, man, htop)' },
  { label: 'y', send: 'y' },
  { label: 'n', send: 'n' },
  { label: 'Space', send: ' ' },
  { label: 'Page Up', send: '\x1b[5~' },
  { label: 'Page Down', send: '\x1b[6~' }
]

/** The terminal's colours, from the theme (tokens.css): its page colour, text, and the cursor's colour. */
function terminalTheme(): { background: string; foreground: string; cursor: string; cursorAccent: string; selectionBackground: string } {
  const css = getComputedStyle(document.documentElement)
  const token = (name: string): string => css.getPropertyValue(name).trim()
  const accent = token('--accent-rgb').split(/\s+/).join(', ')
  return {
    background: token('--color-base'),
    foreground: token('--terminal-text'),
    cursor: token('--color-accent'),
    cursorAccent: token('--color-base'),
    selectionBackground: `rgba(${accent}, 0.35)`
  }
}

export function TerminalApp() {
  const [from, setFrom] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const onOpen = (event: Event): void => setFrom((event as CustomEvent<HTMLElement>).detail)
    window.addEventListener(TERMINAL_EVENT, onOpen)
    return () => window.removeEventListener(TERMINAL_EVENT, onOpen)
  }, [])
  const close = useCallback(() => {
    setFrom((tile) => {
      if (tile?.isConnected) requestAnimationFrame(() => focus(tile))
      if (tile) window.dispatchEvent(new Event(TERMINAL_CLOSED_EVENT))
      return null
    })
  }, [])
  useEffect(() => {
    window.addEventListener(TERMINAL_CLOSE_EVENT, close)
    return () => window.removeEventListener(TERMINAL_CLOSE_EVENT, close)
  }, [close])
  return from ? <TerminalScreen onClose={close} /> : null
}

function TerminalScreen({ onClose }: { onClose: () => void }) {
  const family = useControllerFamily()
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  useEffect(() => void window.steamtv.getSettings().then((s) => setControls(s.controls)), [])
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const fitter = useRef<FitAddon | null>(null)
  const [typing, setTyping] = useState<{ secret: boolean } | null>(null)
  const [keys, setKeys] = useState(false)
  const [ended, setEnded] = useState(false)
  const endedRef = useRef(false)
  endedRef.current = ended
  const [size, setSize] = useState(savedSize)

  const send = useCallback((data: string) => window.steamtv.terminal.input(data), [])

  /** pistonTV's cursor on the terminal, so A is Enter and the keys type into it. */
  const focusTerminal = useCallback(() => {
    const area = term.current?.textarea
    if (area) requestAnimationFrame(() => focus(area))
  }, [])

  const start = useCallback(async () => {
    const t = term.current
    if (!t) return
    const { kept } = await window.steamtv.terminal.open(t.cols, t.rows)
    if (kept) t.write(kept)
    setEnded(false)
    // Opened to run something (openTerminal): typed in as you would, and run.
    if (pendingRun) {
      const run = pendingRun
      pendingRun = null
      window.steamtv.terminal.input(`${run}\r`)
    }
  }, [])

  // The terminal itself, and the shell behind it.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const t = new Terminal({
      fontFamily: "'DejaVu Sans Mono', 'Noto Sans Mono', 'Liberation Mono', monospace",
      fontSize: savedSize,
      theme: terminalTheme(),
      scrollback: 5000,
      cursorBlink: true
    })
    const fit = new FitAddon()
    t.loadAddon(fit)
    t.open(el)
    fit.fit()
    term.current = t
    fitter.current = fit

    const area = t.textarea
    if (area) {
      // The pistonTV cursor sits here: A (a click that isn't a real mouse's) is Enter.
      area.dataset.focusable = ''
      area.dataset.selectSound = 'none'
      area.setAttribute('aria-label', 'terminal')
      area.addEventListener('click', (event) => {
        if (event.isTrusted) return
        if (endedRef.current) void start()
        else send('\r')
      })
      // A keyboard types into the shell, not into pistonTV (Backspace isn't Back here, nor the
      // arrows moves); Ctrl+Shift+Q closes the screen. A remote's Back (BrowserBack) still closes.
      area.addEventListener('keydown', (event) => {
        if (event.key === 'BrowserBack') return
        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'q') {
          event.preventDefault()
          onClose()
        }
        event.stopPropagation()
      })
    }
    const typed = t.onData((data) => send(data))
    const offData = window.steamtv.terminal.onData((text) => t.write(text))
    const offExit = window.steamtv.terminal.onExit(() => {
      t.write('\r\n\x1b[33mThe shell has ended. Press A to start a new one.\x1b[0m\r\n')
      setEnded(true)
    })
    const resized = new ResizeObserver(() => {
      const before = `${t.cols}x${t.rows}`
      fit.fit()
      if (`${t.cols}x${t.rows}` !== before) window.steamtv.terminal.resize(t.cols, t.rows)
    })
    resized.observe(el)
    // A theme chosen while it's open: its colours follow.
    const onTheme = (): void => {
      t.options.theme = terminalTheme()
    }
    window.addEventListener(THEME_CHANGED_EVENT, onTheme)
    void start()
    focusTerminal()
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, onTheme)
      resized.disconnect()
      typed.dispose()
      offData()
      offExit()
      t.dispose()
      term.current = null
    }
  }, [send, start, focusTerminal, onClose])

  // Text size: the terminal refits, and the shell hears its new size.
  useEffect(() => {
    const t = term.current
    if (!t || t.options.fontSize === size) return
    t.options.fontSize = size
    savedSize = size
    fitter.current?.fit()
    window.steamtv.terminal.resize(t.cols, t.rows)
  }, [size])

  const openKeyboard = useCallback(() => {
    const t = term.current
    if (!t) return
    const b = t.buffer.active
    const line = b.getLine(b.baseY + b.cursorY)?.translateToString(true) ?? ''
    play('move')
    setTyping({ secret: asksForPassword(line) })
  }, [])

  // The buttons (not while the keyboard or the keys are up).
  useEffect(() => {
    if (typing || keys) return
    return hookButtons((button) => {
      const pad = navigator.getGamepads().find((p) => p?.connected)
      // R3 + RT is Report a problem: leave RT to it.
      if (button === PAD.r2 && pad?.buttons[PAD.r3]?.pressed) return false
      switch (button) {
        case PAD.x:
          openKeyboard()
          return true
        case PAD.y:
          send('\t')
          return true
        case PAD.view:
          send('\x03')
          play('move')
          return true
        case PAD.menu:
          play('move')
          setKeys(true)
          return true
        case PAD.l2:
        case PAD.r2: {
          const step = button === PAD.r2 ? 1 : -1
          setSize((s) => SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(s) + step))] ?? 24)
          play('move')
          return true
        }
      }
      return false
    })
  }, [typing, keys, openKeyboard, send])

  // The right stick scrolls back through what the shell printed.
  useEffect(() => {
    if (typing || keys) return
    let carry = 0
    return hookSticks((axes, dt) => {
      const ry = axes[3] ?? 0
      if (Math.abs(ry) < STICK_DEAD) return
      carry += Math.sign(ry) * ((Math.abs(ry) - STICK_DEAD) / (1 - STICK_DEAD)) ** 2 * 60 * (dt / 1000)
      const lines = Math.trunc(carry)
      if (lines) {
        carry -= lines
        term.current?.scrollLines(lines)
      }
    })
  }, [typing, keys])

  // The D-pad: arrow keys, as the program in front wants them.
  useEffect(() => {
    if (typing || keys) return
    const onDirection = (event: Event): void => {
      const t = term.current
      const app = t?.modes.applicationCursorKeysMode
      send(`\x1b${app ? 'O' : '['}${ARROWS[(event as CustomEvent<Direction>).detail]}`)
    }
    // L1/R1: a screen back or forward through what's been printed.
    const onTab = (event: Event): void => term.current?.scrollPages((event as CustomEvent<number>).detail)
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    window.addEventListener(TRAP_TAB_EVENT, onTab)
    return () => {
      window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
      window.removeEventListener(TRAP_TAB_EVENT, onTab)
    }
  }, [typing, keys, send])

  // Back from the keyboard or the keys: the cursor goes back on the terminal.
  useEffect(() => {
    if (!typing && !keys) focusTerminal()
  }, [typing, keys, focusTerminal])

  // B closes the screen; the shell carries on.
  useTrapClose(onClose, !typing && !keys)

  return (
    <div className="terminal-app" data-focus-trap="" {...(!typing && !keys ? { 'data-own-directions': '' } : {})}>
      <header className="terminal-bar">
        <span className="terminal-title display">Terminal</span>
        <span className="terminal-note">{ended ? 'The shell has ended' : 'Closing leaves the shell running'}</span>
      </header>
      <div className="terminal-host" ref={host} />
      <footer className="terminal-hints">
        <span className="files-hint">
          <ButtonIcon button={controls.select} family={family} /> Enter
        </span>
        <span className="files-hint">
          <ButtonIcon button={PAD.x} family={family} /> Type
        </span>
        <span className="files-hint">
          <ButtonIcon button={PAD.y} family={family} /> Tab
        </span>
        <span className="files-hint">
          <DpadIcon /> Arrows
        </span>
        <span className="files-hint">
          <ButtonIcon button={PAD.view} family={family} /> Ctrl+C
        </span>
        <span className="files-hint">
          <ButtonIcon button={PAD.menu} family={family} /> More keys
        </span>
        <span className="files-hint">
          <ButtonIcon button={PAD.l2} family={family} />
          <ButtonIcon button={PAD.r2} family={family} /> Size
        </span>
        <span className="files-hint">
          <ButtonIcon button={controls.back} family={family} /> Close
        </span>
      </footer>

      {keys && (
        <KeysPanel
          onKey={(data) => {
            send(data)
            setKeys(false)
          }}
          onEnd={() => {
            window.steamtv.terminal.end()
            setKeys(false)
          }}
          onClose={() => setKeys(false)}
        />
      )}

      {typing && (
        <OnScreenKeyboard
          title={typing.secret ? 'Password' : 'Type a command'}
          secret={typing.secret}
          onDone={(text) => {
            send(`${text}\r`)
            setTyping(null)
          }}
          onCancel={() => setTyping(null)}
        />
      )}
    </div>
  )
}

function KeysPanel({ onKey, onEnd, onClose }: { onKey: (data: string) => void; onEnd: () => void; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const [sure, setSure] = useState(false)
  useTrapClose(onClose)
  useEffect(() => {
    const first = panel.current?.querySelector<HTMLElement>('[data-focusable]')
    if (first) requestAnimationFrame(() => focus(first))
  }, [])
  return (
    <div className="terminal-keys" ref={panel} data-focus-trap="">
      <h3 className="terminal-keys-title display">Keys</h3>
      <div className="terminal-keys-grid">
        {KEYS.map((key) => (
          <button key={key.label} className="terminal-key" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={() => onKey(key.send)}>
            <span className="terminal-key-label">{key.label}</span>
            {key.detail && <span className="terminal-key-detail">{key.detail}</span>}
          </button>
        ))}
      </div>
      <button className="terminal-key terminal-end" tabIndex={-1} data-focusable="" onClick={() => (sure ? onEnd() : setSure(true))} onBlur={() => setSure(false)}>
        <span className="terminal-key-label">{sure ? 'Press again to end it' : 'End the shell'}</span>
        <span className="terminal-key-detail">{sure ? 'Stops whatever it’s running' : 'Start fresh next time'}</span>
      </button>
    </div>
  )
}
