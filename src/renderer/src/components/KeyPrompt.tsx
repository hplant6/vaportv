import { useEffect, useRef, useState } from 'react'
import { focus, focusDefault, useTrapClose } from '../input/focus'
import { introDone } from './Intro'
import { KeyHelp } from './KeyHelp'
import { OnScreenKeyboard } from './Keyboard'
import { toast } from './Toast'
import { WELCOME_CLOSED_EVENT } from './Welcome'

// A window asking for an API key pistonTV's art needs, with the QR code and steps to get one:
// SteamGridDB once on first launch (covers, logos and tiles), and Brave Search when web image
// search is chosen without one. Settings → Artwork has the same keys.

export type KeyService = 'steamgriddb' | 'brave'

export const KEY_SERVICES: Record<KeyService, { name: string; url: string; steps: string[] }> = {
  steamgriddb: {
    name: 'SteamGridDB',
    url: 'https://www.steamgriddb.com/profile/preferences/api',
    steps: ['Scan the code, or go to the address under it on a computer.', 'Log in (with your Steam account is quickest).', 'Under Preferences → API, generate a key.', 'Choose API key below and type it in.']
  },
  brave: {
    name: 'Brave Search',
    url: 'https://api-dashboard.search.brave.com',
    steps: ['Scan the code, or go to the address under it on a computer.', 'Sign up, and subscribe to the free plan.', 'Under API Keys, add a key.', 'Choose API key below and type it in.']
  }
}

const save = (service: KeyService, key: string): Promise<void> =>
  service === 'steamgriddb' ? window.steamtv.setSteamGridDbKey(key) : window.steamtv.setBraveSearchKey(key)

export function KeyPrompt({
  service,
  title,
  message,
  onSaved,
  onClose
}: {
  service: KeyService
  title: string
  message: string
  /** The key's saved (the window then closes itself through onClose). */
  onSaved?: () => void
  onClose: () => void
}) {
  const { name, url, steps } = KEY_SERVICES[service]
  const panel = useRef<HTMLDivElement>(null)
  // Typed on pistonTV's keyboard, as in Settings (a real text box brings Steam's up too).
  const [typing, setTyping] = useState(false)
  const [saving, setSaving] = useState(false)

  useTrapClose(() => !saving && onClose(), !typing)

  useEffect(() => {
    if (typing) return
    const first = panel.current?.querySelector<HTMLElement>('[data-focusable]')
    if (first) requestAnimationFrame(() => focus(first))
  }, [typing])

  if (typing) {
    return (
      <OnScreenKeyboard
        title={`${name} API key`}
        prompt={`Type your ${name} API key`}
        onDone={(key) => {
          setTyping(false)
          const trimmed = key.trim()
          if (!trimmed) return
          setSaving(true)
          void save(service, trimmed).then(() => {
            toast(`${name} key saved`)
            onSaved?.()
            onClose()
          })
        }}
        onCancel={() => setTyping(false)}
      />
    )
  }

  const button = (label: string, onClick: () => void, detail?: string) => (
    <button className="setting-row" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={onClick}>
      <span className="setting-name display">{label}</span>
      {detail && <span className="setting-detail">{detail}</span>}
    </button>
  )

  return (
    <div className="dialog-backdrop key-prompt">
      <div className="dialog-panel" ref={panel} data-focus-trap="">
        <h2 className="section-label display">{title}</h2>
        <p className="dialog-message">{message}</p>
        <KeyHelp url={url} steps={steps} />
        <div className="setting-list">
          {button('Add API key', () => setTyping(true), `Free from ${name}`)}
          {button('Not now', onClose, 'Settings → Artwork has it later')}
        </div>
      </div>
    </div>
  )
}

/**
 * On first launch (after the intro and the welcome tour), once: asks for a SteamGridDB key
 * if there isn't one, so Home's tiles and the games' covers have art from the start.
 */
export function FirstRunKeyPrompt() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const check = (): void => {
      void window.steamtv.getSettings().then((s) => {
        if (!cancelled && !s.steamGridDbKeyHint && !s.steamGridDbAsked) setOpen(true)
      })
    }
    // Waits for the tour when it's showing, so the two don't stack.
    void Promise.all([window.steamtv.welcome.seen(), introDone]).then(([seen]) => {
      if (seen) check()
      else window.addEventListener(WELCOME_CLOSED_EVENT, check, { once: true })
    })
    return () => {
      cancelled = true
      window.removeEventListener(WELCOME_CLOSED_EVENT, check)
    }
  }, [])

  if (!open) return null
  return (
    <KeyPrompt
      service="steamgriddb"
      title="Get artwork for your library"
      message="pistonTV gets cover art, logos and app tiles from SteamGridDB. Its API key is free and takes a minute to get."
      onClose={() => {
        setOpen(false)
        void window.steamtv.setSteamGridDbAsked()
        requestAnimationFrame(focusDefault)
      }}
    />
  )
}
