import { useCallback, useEffect, useRef, useState } from 'react'
import type { BrowserVisit } from '../../../shared/types'
import { DEFAULT_CONTROLS, type Controls } from '../../../shared/controls'
import { addressFor, shortAddress } from '../../../shared/browserAddress'
import { type Direction, focus, OWN_DIRECTION_EVENT, TRAP_TAB_EVENT, useTrapClose } from '../input/focus'
import { hookButtons, hookSticks } from '../input/gamepad'
import { play } from '../input/sounds'
import { ButtonIcon, DpadIcon, useControllerFamily } from './ButtonIcon'
import { OnScreenKeyboard } from './Keyboard'
import { useSoundHold } from '../soundHold'

// The web browser, a built-in app. Pages load in a <webview> (main/browser.ts decides what it
// may do; preload/browserGuest.ts runs in its pages) under a toolbar, on vaporTV's own screen,
// so the cursor and the on-screen keyboard can be drawn over them.
// On a controller: the left stick moves a cursor and A clicks; the right stick scrolls; the
// D-pad jumps between links (the cursor goes to each). X types an address or a search; L1/R1 go
// back and forward; L2/R2 zoom; Y reloads; B goes back a page, then to the start page, then
// closes. A text field clicked brings up the keyboard. On a keyboard: arrows, Enter, Escape,
// Page Up/Down.

/** AppTile fires this for the Web tile (detail: the tile, to come back to). */
export const BROWSER_EVENT = 'steamtv:browser'

/** Standard-mapping buttons the browser takes (the controller's own, as the keyboard's are). */
const PAD = { x: 2, y: 3, l1: 4, r1: 5, l2: 6, r2: 7, r3: 11 } as const

const TOOLBAR_H = 96
const STICK_DEAD = 0.18
/** Cursor speed at full tilt, and the least it moves once past the dead zone (px/s). */
const CURSOR_FAST = 1700
const CURSOR_SLOW = 140
const SCROLL_FAST = 2200
const CURSOR_IDLE_MS = 3000
const ZOOMS = [0.8, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5]

/** Places to start from before there are any of your own. */
const SUGGESTIONS: BrowserVisit[] = [
  { url: 'https://duckduckgo.com/', title: 'DuckDuckGo', at: 0 },
  { url: 'https://en.wikipedia.org/', title: 'Wikipedia', at: 0 },
  { url: 'https://www.reddit.com/', title: 'Reddit', at: 0 },
  { url: 'https://www.imdb.com/', title: 'IMDb', at: 0 }
]

/** Kept while the browser is closed: the zoom chosen. */
let savedZoom = 1.5

/** What the renderer uses of Electron's <webview> element. */
interface WebView extends HTMLElement {
  src: string
  getURL(): string
  getTitle(): string
  canGoBack(): boolean
  canGoForward(): boolean
  goBack(): void
  goForward(): void
  reload(): void
  stop(): void
  setZoomFactor(factor: number): void
  send(channel: string, ...args: unknown[]): Promise<void>
  sendInputEvent(event: Record<string, unknown>): Promise<void>
}

type Typing = { for: 'address'; initial: string } | { for: 'field'; initial: string; label: string; secret: boolean }

export function BrowserApp() {
  const [from, setFrom] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const onOpen = (event: Event): void => setFrom((event as CustomEvent<HTMLElement>).detail)
    window.addEventListener(BROWSER_EVENT, onOpen)
    return () => window.removeEventListener(BROWSER_EVENT, onOpen)
  }, [])
  const close = useCallback(() => {
    setFrom((tile) => {
      if (tile?.isConnected) requestAnimationFrame(() => focus(tile))
      return null
    })
  }, [])
  return from ? <Browser onClose={close} /> : null
}

function Browser({ onClose }: { onClose: () => void }) {
  // Music well down while it's open: pages have their own sound.
  useSoundHold()
  const family = useControllerFamily()
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  useEffect(() => void window.steamtv.getSettings().then((s) => setControls(s.controls)), [])

  /** The page to show; null is the start page. */
  const [url, setUrl] = useState<string | null>(null)
  const [shown, setShown] = useState({ url: '', title: '', loading: false, canBack: false, canForward: false })
  const [error, setError] = useState<string | null>(null)
  const [typing, setTyping] = useState<Typing | null>(null)
  const [zoom, setZoom] = useState(savedZoom)
  const [fullScreen, setFullScreen] = useState(false)
  const [recent, setRecent] = useState<BrowserVisit[] | null>(null)

  const view = useRef<WebView | null>(null)
  const surface = useRef<HTMLButtonElement>(null)
  const cursorEl = useRef<HTMLDivElement>(null)
  const cursor = useRef({ x: 0, y: 0 })
  const lastMoved = useRef(0)
  const scrollCarry = useRef({ x: 0, y: 0 })
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  useEffect(() => {
    if (url === null) void window.steamtv.browser.recent().then(setRecent)
  }, [url])

  const pageBox = (): { w: number; h: number } => {
    const el = view.current
    return el ? { w: el.clientWidth, h: el.clientHeight } : { w: 1920, h: 1080 - TOOLBAR_H }
  }

  /** Draws the cursor where it is (glide: eased, for a D-pad jump) and shows it awhile. */
  const drawCursor = useCallback((glide = false) => {
    const el = cursorEl.current
    if (!el) return
    el.classList.toggle('glide', glide)
    el.style.transform = `translate(${cursor.current.x}px, ${cursor.current.y}px)`
    el.classList.remove('idle')
    lastMoved.current = performance.now()
  }, [])

  const hover = useCallback(() => {
    const { x, y } = cursor.current
    void view.current?.sendInputEvent({ type: 'mouseMove', x: Math.round(x), y: Math.round(y) })
  }, [])

  const go = useCallback((address: string) => {
    if (!address) return
    setError(null)
    if (view.current && url !== null) view.current.src = address
    else setUrl(address)
  }, [url])

  // The page's own events.
  const attach = useCallback((el: WebView | null) => {
    view.current = el
    if (!el) return
    const update = (): void => {
      try {
        setShown({ url: el.getURL(), title: el.getTitle(), loading: shownLoading, canBack: el.canGoBack(), canForward: el.canGoForward() })
      } catch {
        // Not attached yet.
      }
    }
    let shownLoading = false
    el.addEventListener('dom-ready', () => {
      el.setZoomFactor(zoomRef.current)
      update()
    })
    el.addEventListener('did-start-loading', () => {
      shownLoading = true
      update()
    })
    el.addEventListener('did-stop-loading', () => {
      shownLoading = false
      update()
      const page = el.getURL()
      if (page.startsWith('http')) void window.steamtv.browser.visit({ url: page, title: el.getTitle() })
    })
    el.addEventListener('did-navigate', update)
    el.addEventListener('did-navigate-in-page', update)
    el.addEventListener('page-title-updated', update)
    el.addEventListener('did-fail-load', (event) => {
      const e = event as Event & { errorCode: number; errorDescription: string; isMainFrame: boolean; validatedURL: string }
      // -3: a load stopped by another (a redirect, a new address), not a failure.
      if (e.isMainFrame && e.errorCode !== -3) setError(`Couldn’t open ${shortAddress(e.validatedURL)} (${e.errorDescription})`)
    })
    el.addEventListener('enter-html-full-screen', () => setFullScreen(true))
    el.addEventListener('leave-html-full-screen', () => setFullScreen(false))
    el.addEventListener('ipc-message', (event) => {
      const { channel, args } = event as Event & { channel: string; args: unknown[] }
      if (channel === 'target') {
        const [x, y] = args as [number, number]
        cursor.current = { x: x * zoomRef.current, y: y * zoomRef.current }
        drawCursor(true)
        hover()
      } else if (channel === 'edit') {
        const field = args[0] as { value: string; label: string; secret: boolean }
        setTyping({ for: 'field', initial: field.value, label: field.label, secret: field.secret })
      }
    })
  }, [drawCursor, hover])

  // The cursor starts in the middle of the page, and hides when it's been still awhile.
  useEffect(() => {
    if (url === null) return
    const { w, h } = pageBox()
    cursor.current = { x: w / 2, y: h / 2 }
    drawCursor()
    const timer = setInterval(() => {
      if (performance.now() - lastMoved.current > CURSOR_IDLE_MS) cursorEl.current?.classList.add('idle')
    }, 500)
    return () => clearInterval(timer)
  }, [url === null, drawCursor])

  const click = useCallback(() => {
    const el = view.current
    if (!el) return
    const x = Math.round(cursor.current.x)
    const y = Math.round(cursor.current.y)
    void el.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    void el.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
    drawCursor()
    cursorEl.current?.classList.add('pressed')
    setTimeout(() => cursorEl.current?.classList.remove('pressed'), 150)
    // The page may take the focus: vaporTV keeps it, so the controller and keys still come here.
    setTimeout(() => surface.current && focus(surface.current), 60)
  }, [drawCursor])

  const scroll = useCallback((dx: number, dy: number) => {
    const { x, y } = cursor.current
    void view.current?.sendInputEvent({ type: 'mouseWheel', x: Math.round(x), y: Math.round(y), deltaX: -dx, deltaY: -dy, canScroll: true })
  }, [])

  const stepZoom = useCallback((step: 1 | -1) => {
    setZoom((z) => {
      const at = ZOOMS.indexOf(z)
      const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (at < 0 ? ZOOMS.indexOf(1.5) : at) + step))]
      savedZoom = next
      view.current?.setZoomFactor(next)
      return next
    })
    play('move')
  }, [])

  const openAddress = useCallback(() => {
    play('move')
    setTyping({ for: 'address', initial: url === null ? '' : shown.url })
  }, [url, shown.url])

  const onPage = url !== null

  // The buttons (not while the keyboard's up: it has them then).
  useEffect(() => {
    if (typing) return
    return hookButtons((button) => {
      const pad = navigator.getGamepads().find((p) => p?.connected)
      // R3 + RT is Report a problem: leave RT to it.
      if (button === PAD.r2 && pad?.buttons[PAD.r3]?.pressed) return false
      switch (button) {
        case PAD.x:
          openAddress()
          return true
        case PAD.y:
          if (!onPage) return false
          view.current?.reload()
          play('move')
          return true
        case PAD.l1:
          if (onPage && view.current?.canGoBack()) view.current.goBack()
          return true
        case PAD.r1:
          if (onPage && view.current?.canGoForward()) view.current.goForward()
          return true
        case PAD.l2:
          if (onPage) stepZoom(-1)
          return onPage
        case PAD.r2:
          if (onPage) stepZoom(1)
          return onPage
      }
      return false
    })
  }, [typing, onPage, openAddress, stepZoom])

  // The sticks: the cursor and scrolling (only on a page, not while typing).
  useEffect(() => {
    if (!onPage || typing) return
    let usingStick = false
    return hookSticks((axes, dt) => {
      const [lx = 0, ly = 0, rx = 0, ry = 0] = axes
      const mag = Math.hypot(lx, ly)
      if (mag > STICK_DEAD) {
        const t = (Math.min(mag, 1) - STICK_DEAD) / (1 - STICK_DEAD)
        const speed = CURSOR_SLOW + (CURSOR_FAST - CURSOR_SLOW) * t * t
        const { w, h } = pageBox()
        cursor.current = {
          x: Math.min(w - 1, Math.max(0, cursor.current.x + (lx / mag) * speed * (dt / 1000))),
          y: Math.min(h - 1, Math.max(0, cursor.current.y + (ly / mag) * speed * (dt / 1000)))
        }
        if (!usingStick) void view.current?.send('unmark')
        usingStick = true
        drawCursor()
        hover()
      } else usingStick = false
      const carry = scrollCarry.current
      if (Math.abs(rx) > STICK_DEAD) carry.x += Math.sign(rx) * ((Math.abs(rx) - STICK_DEAD) / (1 - STICK_DEAD)) ** 2 * SCROLL_FAST * (dt / 1000)
      if (Math.abs(ry) > STICK_DEAD) carry.y += Math.sign(ry) * ((Math.abs(ry) - STICK_DEAD) / (1 - STICK_DEAD)) ** 2 * SCROLL_FAST * (dt / 1000)
      const sx = Math.trunc(carry.x)
      const sy = Math.trunc(carry.y)
      if (sx || sy) {
        carry.x -= sx
        carry.y -= sy
        scroll(sx, sy)
      }
    })
  }, [onPage, typing, drawCursor, hover, scroll])

  // The D-pad (arrows on a keyboard) on a page: to the next link that way.
  useEffect(() => {
    if (!onPage) return
    const onDirection = (event: Event): void => {
      void view.current?.send('nav', (event as CustomEvent<Direction>).detail)
      play('move')
    }
    // Page Up/Down on a keyboard: a screen's worth.
    const onTab = (event: Event): void => scroll(0, (event as CustomEvent<number>).detail * pageBox().h * 0.8)
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    window.addEventListener(TRAP_TAB_EVENT, onTab)
    return () => {
      window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
      window.removeEventListener(TRAP_TAB_EVENT, onTab)
    }
  }, [onPage, scroll])

  // Where the cursor (vaporTV's) goes: the page surface on a page, the search button on the start page.
  useEffect(() => {
    if (typing) return
    requestAnimationFrame(() => {
      const target = onPage ? surface.current : document.querySelector<HTMLElement>('.browser-start [data-focusable]')
      if (target) focus(target)
    })
  }, [onPage, typing])

  // A keyboard's usual browser keys: Ctrl+L the address, Alt+arrows back and forward, Ctrl+R
  // reload, Ctrl +/- zoom. Before vaporTV's own key handling, so they don't also move.
  useEffect(() => {
    if (typing) return
    const onKey = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase()
      let act: (() => void) | null = null
      if (event.ctrlKey && key === 'l') act = openAddress
      else if (event.ctrlKey && key === 'r' && onPage) act = () => view.current?.reload()
      else if (event.ctrlKey && (key === '=' || key === '+') && onPage) act = () => stepZoom(1)
      else if (event.ctrlKey && key === '-' && onPage) act = () => stepZoom(-1)
      else if (event.altKey && key === 'arrowleft' && onPage) act = () => view.current?.canGoBack() && view.current.goBack()
      else if (event.altKey && key === 'arrowright' && onPage) act = () => view.current?.canGoForward() && view.current.goForward()
      if (!act) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) act()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [typing, onPage, openAddress, stepZoom])

  // B: back a page; from the first, the start page; from there, close.
  useTrapClose(() => {
    if (fullScreen) {
      void view.current?.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
      return
    }
    if (onPage && view.current?.canGoBack()) return view.current.goBack()
    if (onPage) {
      setUrl(null)
      setError(null)
      return
    }
    onClose()
  }, !typing)

  const typed = (text: string): void => {
    if (!typing) return
    if (typing.for === 'address') go(addressFor(text))
    else void view.current?.send('set-text', text, true)
    setTyping(null)
  }

  return (
    <div className={`browser-app${fullScreen ? ' full' : ''}`} data-focus-trap="" {...(onPage && !typing ? { 'data-own-directions': '' } : {})}>
      <div className="settings-scrim" aria-hidden="true" />
      <header className="browser-bar" style={{ height: TOOLBAR_H }}>
        <span className="browser-title display">Web</span>
        <span className={`browser-address${shown.loading && onPage ? ' loading' : ''}`}>
          {onPage ? (
            <>
              <span className="browser-page-title">{shown.title || shortAddress(shown.url || url)}</span>
              <span className="browser-host">{shortAddress(shown.url || url)}</span>
            </>
          ) : (
            <span className="browser-host">Start</span>
          )}
        </span>
        <span className="browser-hints">
          <span className="files-hint">
            <ButtonIcon button={PAD.x} family={family} /> Address
          </span>
          {onPage && (
            <>
              <span className="files-hint">
                <ButtonIcon button={PAD.l1} family={family} />
                <ButtonIcon button={PAD.r1} family={family} /> Back / Forward
              </span>
              <span className="files-hint">
                <ButtonIcon button={PAD.l2} family={family} />
                <ButtonIcon button={PAD.r2} family={family} /> Zoom {Math.round(zoom * 100)}%
              </span>
              <span className="files-hint">
                <ButtonIcon button={PAD.y} family={family} /> Reload
              </span>
            </>
          )}
          <span className="files-hint">
            <ButtonIcon button={controls.back} family={family} /> {onPage ? 'Back' : 'Close'}
          </span>
        </span>
      </header>

      {onPage ? (
        <div className="browser-page" style={{ top: fullScreen ? 0 : TOOLBAR_H }}>
          <webview ref={attach as (el: HTMLElement | null) => void} src={url} partition="persist:browser" className="browser-view" />
          {/* Where vaporTV's own focus sits on a page: A or Enter clicks at the cursor. */}
          <button ref={surface} className="browser-surface" tabIndex={-1} data-focusable="" data-select-sound="none" aria-label="page" onClick={click} />
          <div ref={cursorEl} className="browser-cursor" aria-hidden="true" />
          {error && <p className="browser-error">{error}</p>}
        </div>
      ) : (
        <StartPage recent={recent} family={family} select={controls.select} onSearch={openAddress} onOpen={go} onForget={() => void window.steamtv.browser.forget().then(() => setRecent([]))} />
      )}

      {typing && (
        <OnScreenKeyboard
          title={typing.for === 'address' ? 'Search or type an address' : typing.label || 'Type'}
          initial={typing.initial}
          secret={typing.for === 'field' && typing.secret}
          onDone={typed}
          onCancel={() => setTyping(null)}
        />
      )}
    </div>
  )
}

function StartPage({
  recent,
  family,
  select,
  onSearch,
  onOpen,
  onForget
}: {
  recent: BrowserVisit[] | null
  family: ReturnType<typeof useControllerFamily>
  select: number
  onSearch: () => void
  onOpen: (url: string) => void
  onForget: () => void
}) {
  const sites = recent && recent.length ? recent : SUGGESTIONS
  // Signing out of every site is one press too easy: the first asks.
  const [sure, setSure] = useState(false)
  return (
    <div className="browser-start">
      <button className="browser-search" tabIndex={-1} data-focusable="" onClick={onSearch}>
        <span className="browser-search-text">Search or type an address</span>
      </button>
      <h3 className="browser-section display">{recent && recent.length ? 'Recent' : 'Try'}</h3>
      <div className="browser-sites">
        {sites.slice(0, 12).map((site) => (
          <button key={site.url} className="browser-site" tabIndex={-1} data-focusable="" onClick={() => onOpen(site.url)}>
            <span className="browser-site-letter display" aria-hidden="true">
              {(site.title || shortAddress(site.url)).trim().charAt(0).toUpperCase()}
            </span>
            <span className="browser-site-title">{site.title || shortAddress(site.url)}</span>
            <span className="browser-site-host">{shortAddress(site.url)}</span>
          </button>
        ))}
      </div>
      {recent && recent.length > 0 && (
        <button className="browser-forget" tabIndex={-1} data-focusable="" onClick={() => (sure ? onForget() : setSure(true))} onBlur={() => setSure(false)}>
          {sure ? 'Press again to clear (signs you out of sites)' : 'Clear history and sign-ins'}
        </button>
      )}
      <p className="browser-help">
        <span className="files-hint">
          Left stick: cursor · <ButtonIcon button={select} family={family} /> click · Right stick: scroll · <DpadIcon /> links
        </span>
      </p>
    </div>
  )
}
