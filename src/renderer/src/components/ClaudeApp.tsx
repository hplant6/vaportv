import QRCode from 'qrcode'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ClaudeEvent, ClaudeLoginState, VoiceState } from '../../../shared/types'
import { DEFAULT_CONTROLS, type Controls } from '../../../shared/controls'
import { CLAUDE_QUIET_EVENT, CLAUDE_TALK_EVENT, type Direction, focus, OWN_DIRECTION_EVENT, useTrapCloseSlot } from '../input/focus'
import { keepAwake } from '../input/idle'
import { play } from '../input/sounds'
import { ButtonIcon, useControllerFamily } from './ButtonIcon'
import { errorText } from './GooglePhotos'
import { OnScreenKeyboard } from './Keyboard'
import { Spinner } from './LaunchOverlay'
import { useSoundHold } from '../soundHold'

// The Claude app (its tile is in Apps): a spoken conversation with Claude Code. It listens,
// Claude answers aloud and in large type, then it listens again, until nothing is said. A
// on the big button (or R3, or a remote's Menu) talks, or talks over a reply; B closes.
// The conversation is kept while pistonTV runs; New chat starts another. While Claude works
// (reading files, running commands) the spinner and a line say what it's doing; anything that
// changes or runs something waits for Allow or Deny here (B denies).

/** AppTile fires this for the Claude tile (detail: the tile, to come back to). */
export const CLAUDE_EVENT = 'steamtv:claude'

/** Up and down scroll the conversation by this much. */
const SCROLL_PX = 240

interface Message {
  role: 'user' | 'claude'
  text: string
  error?: boolean
}

/** What the conversation is doing: the button and the line under it follow this. */
type Phase = 'checking' | 'setup' | 'idle' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'approving'

/** A request to approve: what it would do, in words, and the command or file underneath. */
interface Request {
  id: string
  description: string
  detail: string
}

/** Kept while the screen is closed, as the conversation is. */
let saved: Message[] = []

const SOFT_MISSES = /didn['’]t hear anything|didn['’]t catch that/i

export function ClaudeApp() {
  const [from, setFrom] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const onOpen = (event: Event): void => setFrom((event as CustomEvent<HTMLElement>).detail)
    window.addEventListener(CLAUDE_EVENT, onOpen)
    return () => window.removeEventListener(CLAUDE_EVENT, onOpen)
  }, [])
  const close = useCallback(() => {
    setFrom((tile) => {
      if (tile?.isConnected) requestAnimationFrame(() => focus(tile))
      return null
    })
  }, [])
  return from ? <Conversation onClose={close} /> : null
}

function Conversation({ onClose }: { onClose: () => void }) {
  // Music well down, a film paused, while it's open.
  useSoundHold()
  const root = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const talkButton = useRef<HTMLButtonElement>(null)
  const [messages, setMessagesState] = useState<Message[]>(saved)
  const [phase, setPhaseState] = useState<Phase>('checking')
  const [note, setNote] = useState<string | null>(null)
  const [setupText, setSetupText] = useState('')
  /** Signing in from a phone: where it's at, and the QR code for its page. */
  const [login, setLogin] = useState<ClaudeLoginState | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  /** What Claude is doing between words (a tool in use), and a request waiting for Allow or Deny. */
  const [working, setWorking] = useState<string | null>(null)
  /** Whether it's speaking now (the stop button's for that). */
  const [isSpeaking, setIsSpeaking] = useState(false)
  /** Speak replies (the speaker button), as saved; off, they're only written. */
  const [speakOn, setSpeakOn] = useState(true)
  /** The microphone's actually recording (it takes a moment to start): talk now. */
  const [micReady, setMicReadyState] = useState(false)
  const micReadyRef = useRef(false)
  const setMicReady = (ready: boolean): void => {
    micReadyRef.current = ready
    setMicReadyState(ready)
  }
  /** It's recording and has heard speech: the button sends. Before that, a press just keeps it listening. */
  const [heardSpeech, setHeardSpeechState] = useState(false)
  const heardSpeechRef = useRef(false)
  const setHeardSpeech = (heard: boolean): void => {
    if (heardSpeechRef.current === heard) return
    heardSpeechRef.current = heard
    setHeardSpeechState(heard)
  }
  const [request, setRequestState] = useState<Request | null>(null)
  const requestRef = useRef<Request | null>(null)
  const allowButton = useRef<HTMLButtonElement>(null)
  const family = useControllerFamily()
  // Read by the IPC listeners, which are set up once.
  const phaseRef = useRef<Phase>('checking')
  const replyDone = useRef(true)
  const speaking = useRef(false)

  const setPhase = (next: Phase): void => {
    phaseRef.current = next
    setPhaseState(next)
  }
  const setRequest = (next: Request | null): void => {
    requestRef.current = next
    setRequestState(next)
  }
  const setMessages = (update: (m: Message[]) => Message[]): void =>
    setMessagesState((m) => {
      saved = update(m)
      return saved
    })

  /** No microphone (most TVs have none): you type to Claude, and it doesn't listen after a reply. */
  const [noMic, setNoMicState] = useState(false)
  const noMicRef = useRef(false)
  const setNoMic = (none: boolean): void => {
    noMicRef.current = none
    setNoMicState(none)
  }
  /** The last thing sent was typed: after the reply it waits for you, rather than listening. */
  const typedLast = useRef(false)
  /** pistonTV's keyboard is up, to type to Claude. */
  const [typing, setTyping] = useState(false)

  const listen = useCallback((): void => {
    if (noMicRef.current) {
      setPhase('idle')
      return
    }
    setNote(null)
    setMicReady(false)
    setHeardSpeech(false)
    talkButton.current?.style.setProperty('--level', '0')
    setPhase('listening')
    window.steamtv.startVoice('conversation')
  }, [])

  /** A reply ends once it's all written and all said: then it's the user's turn again. */
  const afterReply = useCallback((): void => {
    if (!replyDone.current || speaking.current) return
    if (phaseRef.current !== 'thinking' && phaseRef.current !== 'speaking') return
    if (typedLast.current) setPhase('idle')
    else listen()
  }, [listen])

  /** Sends what was typed, as what was heard is sent. */
  const sendTyped = useCallback((text: string): void => {
    if (!text.trim()) return
    typedLast.current = true
    setNote(null)
    replyDone.current = false
    setMessages((m) => [...m, { role: 'user', text: text.trim() }, { role: 'claude', text: '' }])
    setPhase('thinking')
    window.steamtv.claude.send(text.trim()).catch((err: unknown) => {
      replyDone.current = true
      setMessages((m) => [...m.slice(0, -1), { role: 'claude', text: errorText(err), error: true }])
      setPhase('idle')
    })
  }, [])

  /** Type instead of talking: listening stops while the keyboard's up. */
  const openKeyboard = useCallback((): void => {
    const now = phaseRef.current
    if (now === 'checking' || now === 'setup' || now === 'approving' || now === 'thinking' || now === 'speaking' || now === 'hearing') return
    window.steamtv.stopVoice()
    setMicReady(false)
    setPhase('idle')
    setTyping(true)
  }, [])

  /** The stop button and X: no more speaking for this reply. It's still written out, and when it's done it listens as usual. */
  const quiet = useCallback((): void => {
    if (!speaking.current) return
    window.steamtv.claude.quiet()
    if (phaseRef.current === 'speaking') setPhase('thinking')
  }, [])

  /** Speak replies on or off; off also stops what's being said now. */
  const toggleSpeak = (): void => {
    const on = !speakOn
    setSpeakOn(on)
    void window.steamtv.claude.setSpeak(on)
  }

  /** The big button, R3 and a remote's Menu: talk, send what's been said, or talk over the reply. */
  const talk = useCallback((): void => {
    const now = phaseRef.current
    if (now === 'checking' || now === 'setup' || now === 'hearing' || now === 'approving') return
    // No microphone: the big button types.
    if (noMicRef.current && (now === 'idle' || now === 'listening')) return openKeyboard()
    play('talk')
    if (now === 'listening') {
      // Pressed to talk while it's already listening (it listens by itself after a reply, and the
      // mic takes a moment to start): it carries on listening, rather than stopping or sending nothing.
      if (!micReadyRef.current) return
      // Send: no waiting for the pause that ends it. (Before any speech, the voice side waits on.)
      window.steamtv.finishVoice()
      if (heardSpeechRef.current) setPhase('hearing')
      return
    }
    if (now === 'thinking' || now === 'speaking') {
      window.steamtv.claude.interrupt()
      setWorking(null)
      replyDone.current = true
      speaking.current = false
      setMessages((m) => (m.length && m[m.length - 1].role === 'claude' && !m[m.length - 1].text ? m.slice(0, -1) : m))
    }
    if (noMicRef.current) return setPhase('idle')
    typedLast.current = false
    listen()
  }, [listen, openKeyboard])

  /** Not signed in: show the QR code to sign in from a phone. */
  const signIn = useCallback((): void => {
    window.steamtv.stopVoice()
    setSetupText('')
    setPhase('setup')
    setLogin(null)
    setQr(null)
    window.steamtv.claude.signIn()
  }, [])

  /** Allow or Deny: Claude carries on (or hears no), and the cursor goes back to the talk button. */
  const answer = useCallback((allow: boolean): void => {
    const asked = requestRef.current
    if (!asked) return
    play('move')
    window.steamtv.claude.answer(asked.id, allow)
    setRequest(null)
    setWorking(allow ? asked.description : null)
    setPhase('thinking')
    requestAnimationFrame(() => talkButton.current && focus(talkButton.current))
  }, [])

  const newChat = (): void => {
    window.steamtv.stopVoice()
    window.steamtv.claude.reset()
    setWorking(null)
    setRequest(null)
    replyDone.current = true
    speaking.current = false
    setMessages(() => [])
    setNote(null)
    setPhase('idle')
    if (talkButton.current) focus(talkButton.current)
  }

  // Open: speak replies, hold the screensaver (the music goes well down: useSoundHold), then start listening.
  useEffect(() => {
    window.steamtv.claude.setOpen(true)
    const holder = {}
    keepAwake(holder, true)
    window.steamtv.getSettings().then((s) => setControls(s.controls))
    window.steamtv.claude.status().then((status) => {
      setSpeakOn(status.speak)
      setNoMic(!status.mic)
      if (!status.installed) {
        setSetupText('Claude Code isn’t installed on this box. Install it from Desktop Mode or over SSH, sign in once, then open this again.')
        return setPhase('setup')
      }
      if (!status.signedIn) return signIn()
      if (!status.speech) setNote('Speech isn’t in this build: replies are shown, not spoken.')
      replyDone.current = !status.busy
      if (status.busy) setPhase('thinking')
      else listen()
    })
    return () => {
      window.steamtv.stopVoice()
      window.steamtv.claude.cancelSignIn()
      window.steamtv.claude.setOpen(false)
      keepAwake(holder, false)
    }
  }, [listen, signIn])

  useEffect(() => {
    if (talkButton.current) focus(talkButton.current)
  }, [])

  useEffect(() => {
    const offVoice = window.steamtv.onVoice((state: VoiceState, purpose) => {
      if (purpose !== 'conversation') return
      if (state.phase === 'preparing') setNote('Getting speech recognition ready (first time only)…')
      else if (state.phase === 'listening') setMicReady(true)
      else if (state.phase === 'thinking') setPhase('hearing')
      else if (state.phase === 'heard') {
        typedLast.current = false
        setNote(null)
        replyDone.current = false
        setMessages((m) => [...m, { role: 'user', text: state.text }, { role: 'claude', text: '' }])
        setPhase('thinking')
        window.steamtv.claude.send(state.text).catch((err: unknown) => {
          replyDone.current = true
          setMessages((m) => [...m.slice(0, -1), { role: 'claude', text: errorText(err), error: true }])
          setPhase('idle')
        })
      } else if (state.phase === 'error') {
        setPhase('idle')
        // Unplugged since it opened: type from here on.
        if (/no microphone/i.test(state.message)) {
          setNoMic(true)
          setNote('No microphone: press the button to type instead.')
        } else if (!SOFT_MISSES.test(state.message)) setNote(state.message)
      }
    })
    // The button's ring follows the mic's level: plainly recording, and hearing you.
    const offLevel = window.steamtv.onVoiceLevel((level, speech) => {
      if (phaseRef.current !== 'listening') return
      talkButton.current?.style.setProperty('--level', level.toFixed(3))
      setHeardSpeech(speech)
    })
    const offEvent = window.steamtv.claude.onEvent((event: ClaudeEvent) => {
      if (event.type === 'delta') {
        setNote(null)
        setWorking(null)
        setMessages((m) => {
          const last = m[m.length - 1]
          return last?.role === 'claude' ? [...m.slice(0, -1), { ...last, text: last.text + event.text }] : [...m, { role: 'claude', text: event.text }]
        })
      } else if (event.type === 'tool') {
        setWorking((now) => event.detail ?? now ?? 'Working')
      } else if (event.type === 'permission') {
        // Nothing changes until it's answered: stop listening, put the cursor on Allow.
        window.steamtv.stopVoice()
        setWorking(null)
        setRequest({ id: event.id, description: event.description, detail: event.detail })
        setPhase('approving')
        requestAnimationFrame(() => allowButton.current && focus(allowButton.current))
      } else if (event.type === 'permissionDone') {
        if (requestRef.current?.id === event.id) {
          setRequest(null)
          if (phaseRef.current === 'approving') setPhase('thinking')
        }
      } else if (event.type === 'done') {
        setNote(null)
        setWorking(null)
        replyDone.current = true
        afterReply()
      } else if (event.type === 'error') {
        replyDone.current = true
        setNote(null)
        setWorking(null)
        setRequest(null)
        setMessages((m) => {
          const last = m[m.length - 1]
          const rest = last?.role === 'claude' && !last.text ? m.slice(0, -1) : m
          return event.signIn ? rest : [...rest, { role: 'claude', text: event.message, error: true }]
        })
        if (event.signIn) signIn()
        else setPhase('idle')
      } else if (event.type === 'speechError') {
        setNote(event.message)
      }
    })
    const offSpeaking = window.steamtv.claude.onSpeaking((on) => {
      speaking.current = on
      setIsSpeaking(on)
      if (on && phaseRef.current === 'thinking' && !requestRef.current) setPhase('speaking')
      if (!on) afterReply()
    })
    const offLogin = window.steamtv.claude.onLogin((state) => {
      setLogin(state)
      if (state.phase === 'waiting')
        QRCode.toDataURL(state.url, { margin: 1, width: 360, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
          .then(setQr)
          .catch(() => setQr(null))
      if (state.phase === 'done') {
        setLogin(null)
        setQr(null)
        setNote('Signed in.')
        listen()
      }
    })
    const offTalk = window.steamtv.claude.onTalk(talk)
    window.addEventListener(CLAUDE_TALK_EVENT, talk)
    window.addEventListener(CLAUDE_QUIET_EVENT, quiet)
    return () => {
      window.removeEventListener(CLAUDE_QUIET_EVENT, quiet)
      offVoice()
      offLevel()
      offEvent()
      offSpeaking()
      offTalk()
      offLogin()
      window.removeEventListener(CLAUDE_TALK_EVENT, talk)
    }
  }, [afterReply, talk, quiet, signIn, listen])

  // B closes; up and down scroll the conversation, left and right move between the buttons.
  const closeSlot = useTrapCloseSlot()
  useEffect(() => {
    const onBack = (): void => (requestRef.current ? answer(false) : onClose())
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction === 'up' || direction === 'down') {
        log.current?.scrollBy({ top: direction === 'up' ? -SCROLL_PX : SCROLL_PX, behavior: 'smooth' })
        return
      }
      const buttons = [...(root.current?.querySelectorAll<HTMLElement>('.claude-controls [data-focusable], .claude-approve [data-focusable]') ?? [])]
      const at = buttons.indexOf(document.activeElement as HTMLElement)
      const next = buttons[at + (direction === 'right' ? 1 : -1)]
      if (next) {
        play('move')
        focus(next)
      }
    }
    closeSlot.current = onBack
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    return () => {
      closeSlot.current = null
      window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
    }
  }, [onClose, answer])

  // A failed sign-in: the cursor on Try again.
  useEffect(() => {
    const retry = login?.phase === 'failed' && root.current?.querySelector<HTMLElement>('.claude-new')
    if (retry) focus(retry)
  }, [login])

  // The newest words stay in view as they arrive.
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, working, request])

  const status: Record<Phase, string> = {
    checking: 'Starting…',
    setup: 'Not set up',
    idle: 'Press to talk',
    listening: 'Listening · talk now',
    hearing: 'Got it…',
    thinking: 'Thinking…',
    speaking: 'Speaking · press to talk over it',
    approving: 'Needs your OK'
  }

  return (
    <div className={`claude-app${phase === 'setup' ? ' signing-in' : ''}`} ref={root} data-focus-trap="" data-own-directions="">
      <div className="settings-scrim" aria-hidden="true" />
      <h2 className="claude-title display">Claude</h2>

      <div className="claude-log" ref={log}>
        {phase === 'setup' && setupText ? (
          <p className="claude-empty">{setupText}</p>
        ) : phase === 'setup' ? (
          <div className="claude-signin">
            <div className="claude-qr">{qr && login?.phase !== 'failed' ? <img src={qr} alt="" /> : <span className="claude-dots" />}</div>
            <div className="claude-signin-text">
              <h3 className="display">Sign in to Claude</h3>
              {login?.phase === 'failed' ? (
                <p>{login.message}</p>
              ) : login?.phase === 'checking' ? (
                <p>Checking the code…</p>
              ) : (
                <>
                  {login?.phase === 'waiting' && login.message && <p className="claude-signin-warn">{login.message}</p>}
                  <ol>
                    <li>Scan the code with your phone (on the same Wi-Fi as this TV).</li>
                    <li>Sign in with your Claude account and copy the code it shows.</li>
                    <li>Paste it on your phone and tap Finish.</li>
                  </ol>
                  {login?.phase === 'waiting' && <p className="claude-signin-url">{login.url}</p>}
                </>
              )}
            </div>
          </div>
        ) : messages.length === 0 ? (
          <p className="claude-empty">{noMic ? `Type a question with the button below${speakOn ? ': answers are short and spoken aloud.' : '.'}` : speakOn ? 'Ask anything. Answers are short and spoken aloud.' : 'Ask anything. Answers are short and only written; the speaker button turns speaking back on.'}</p>
        ) : (
          messages.map((m, i) =>
            m.role === 'user' ? (
              <p key={i} className="claude-user">
                {m.text}
              </p>
            ) : (
              (m.text || (!working && !request)) && (
                <p key={i} className={`claude-reply${m.error ? ' error' : ''}`}>
                  {m.text || <span className="claude-dots" aria-label="Thinking" />}
                </p>
              )
            )
          )
        )}
        {working && !request && phase !== 'setup' && (
          <div className="claude-working" aria-live="polite">
            <span className="claude-working-spin" aria-hidden="true">
              <Spinner />
            </span>
            <span className="claude-working-text">{working}…</span>
          </div>
        )}
        {request && (
          <div className="claude-approve">
            <p className="claude-approve-label">Claude wants to</p>
            <p className="claude-approve-what display">{request.description}</p>
            {request.detail && <p className="claude-approve-detail">{request.detail}</p>}
            <div className="claude-approve-buttons">
              <button ref={allowButton} className="claude-approve-btn allow display" tabIndex={-1} data-focusable="" onClick={() => answer(true)}>
                Allow
              </button>
              <button className="claude-approve-btn display" tabIndex={-1} data-focusable="" onClick={() => answer(false)}>
                Deny
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="claude-controls">
        {phase !== 'setup' && !request && (
          <div className="claude-options">
            {/* Speak replies, on or off (kept): a speaker, struck through when off. */}
            <button
              className={`claude-stop claude-speak${speakOn ? '' : ' off'}`}
              tabIndex={-1}
              role="switch"
              aria-checked={speakOn}
              data-focusable=""
              data-select-sound="move"
              aria-label={speakOn ? 'Speak replies: on' : 'Speak replies: off'}
              title={speakOn ? 'Speak replies: on' : 'Speak replies: off'}
              onClick={toggleSpeak}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="claude-speak-body" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
                {speakOn ? (
                  <path className="claude-speak-waves" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
                ) : (
                  <path className="claude-speak-waves" d="M16 9.5l5 5M21 9.5l-5 5" />
                )}
              </svg>
            </button>
            {/* Stop speaking (X): dimmed while nothing's being said. */}
            <button
              className={`claude-stop${isSpeaking ? '' : ' idle'}`}
              tabIndex={-1}
              data-focusable=""
              data-select-sound="move"
              aria-label="Stop speaking"
              title="Stop speaking"
              onClick={quiet}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
            </button>
          </div>
        )}
        <button
          ref={talkButton}
          className={`claude-talk phase-${phase}${phase === 'listening' && !micReady ? ' mic-starting' : ''}${phase === 'listening' && heardSpeech ? ' heard-speech' : ''}`}
          tabIndex={-1}
          data-focusable={request ? undefined : ''}
          // talk() plays Henry's voice-click itself, for R3 and a remote's Menu too.
          data-select-sound="none"
          aria-label={status[phase]}
          onClick={talk}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {phase === 'listening' && heardSpeech ? (
              // Send: an arrow up.
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            ) : noMic && phase === 'idle' ? (
              // No microphone: a keyboard.
              <path d="M3 7h18v10H3zM6.5 10h1M10 10h1M13.5 10h1M17 10h.5M6.5 13.5h1M9 13.5h6M17 13.5h.5" />
            ) : (
              <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
            )}
          </svg>
        </button>
        <p className="claude-status display" aria-live="polite">
          {noMic && phase === 'idle' ? 'Press to type' : phase === 'setup' && !setupText ? 'Waiting for your phone' : phase === 'listening' && !micReady ? 'Starting the mic… wait a moment' : phase === 'listening' && heardSpeech ? 'Hearing you · pause or press to send' : status[phase]}
        </p>
        {note && <p className="claude-note">{note}</p>}
        <div className="claude-side">
          {login?.phase === 'failed' ? (
            <button className="claude-new display" tabIndex={-1} data-focusable="" onClick={signIn}>
              Try again
            </button>
          ) : (
            phase !== 'setup' &&
            !request && (
              <>
                {/* Type instead (the big button types already when there's no microphone). */}
                {!noMic && (
                  <button className="claude-new display" tabIndex={-1} data-focusable="" onClick={openKeyboard}>
                    Type
                  </button>
                )}
                <button className="claude-new display" tabIndex={-1} data-focusable="" onClick={newChat}>
                  New chat
                </button>
              </>
            )
          )}
        </div>
      </div>
      {typing && (
        <OnScreenKeyboard
          title="Claude"
          prompt="Ask Claude anything"
          onDone={(text) => {
            setTyping(false)
            sendTyped(text)
            requestAnimationFrame(() => talkButton.current && focus(talkButton.current))
          }}
          onCancel={() => {
            setTyping(false)
            requestAnimationFrame(() => talkButton.current && focus(talkButton.current))
          }}
        />
      )}

      <div className="claude-hints">
        {phase !== 'setup' && (
          <span className="files-hint">
            <ButtonIcon button={controls.select} family={family} /> {request ? 'Choose' : phase === 'listening' && heardSpeech ? 'Send' : phase === 'listening' ? 'Listening' : noMic ? 'Type' : 'Talk'}
          </span>
        )}
        {isSpeaking && (
          <span className="files-hint">
            <ButtonIcon button={controls.playlist} family={family} /> Stop speaking
          </span>
        )}
        <span className="files-hint">
          <ButtonIcon button={controls.back} family={family} /> {request ? 'Deny' : 'Close'}
        </span>
      </div>
    </div>
  )
}
