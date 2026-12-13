import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_CONTROLS, type ControlAction, type Controls } from '../../../shared/controls'
import type { ClaudeLoginState, ClaudeStatus, LocationSettings } from '../../../shared/types'
import { refreshTabs } from '../availableTabs'
import { focus, focusDefault, useTrapClose } from '../input/focus'
import { AddShare } from '../music/AddShare'
import { PhoneUpload } from '../music/PhoneUpload'
import { HOME_CHANGED_EVENT } from '../screens/Settings'
import { ButtonIcon, DpadIcon, useControllerFamily } from './ButtonIcon'
import { CLAUDE_EVENT } from './ClaudeApp'
import { ConsoleSetup, consolesReady, FolderPicker } from './ConsoleSetup'
import { FilePicker } from './FilePicker'
import { OverStage } from './GooglePhotos'
import { introDone } from './Intro'
import { KEY_SERVICES } from './KeyPrompt'
import { KeyHelp } from './KeyHelp'
import { OnScreenKeyboard } from './Keyboard'
import { LocationDialog, WEATHER_CHANGED_EVENT } from './LocationDialog'
import { MediaServerSettings } from './MediaServerSettings'
import { openTerminal, TERMINAL_CLOSED_EVENT, TERMINAL_CLOSE_EVENT } from './TerminalApp'
import { toast } from './Toast'

// Onboarding (Henry, 2026-12-09; docs/onboarding-plan.md): pistonTV's first run, and Settings → Help
// → Set up pistonTV after. Six slides, each one working rather than describing: Welcome (getting
// around, the weather's place), art for your games (SteamGridDB), your consoles (the games folder, EmuDeck), your videos (a share, a folder, a
// media server), your music (a share, your phone, a drive) and Claude (installed in the Terminal,
// in front of you, then signed in with your phone). Each says whether it's connected, checked as
// it shows. Next (Skip while it isn't), Back, or Set up later to leave; B goes back a slide.

/** Settings fires this to open it again. */
export const OPEN_ONBOARDING_EVENT = 'steamtv:open-onboarding'

/** Anthropic's installer, as the Claude guide has it; the echo says how it ended, for the slide to see. */
const INSTALL_CLAUDE = 'curl -fsSL https://claude.ai/install.sh | bash'
const INSTALL_RUN = `${INSTALL_CLAUDE}; echo "pistonTV: install finished ($?)"`
const INSTALL_DONE = /install finished \((\d+)\)/

const SLIDES = ['welcome', 'art', 'consoles', 'video', 'music', 'claude'] as const
type Slide = (typeof SLIDES)[number]

/** Another window over the slides: one at a time holds the cursor. */
type Over = 'location' | 'key' | 'folder-games' | 'share-video' | 'folder-video' | 'share-music' | 'phone' | 'copy-music' | 'terminal' | null

/** Each slide's state, for its badge: connected (and what), or not yet (null). */
type Status = Record<Slide, string | null>

const plural = (n: number, one: string): string => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

async function readStatus(): Promise<Status> {
  const [settings, location, folders, accounts, sources, claude, consoles] = await Promise.all([
    window.steamtv.getSettings(),
    window.steamtv.location.get(),
    window.steamtv.media.localFolders().catch(() => []),
    window.steamtv.media.accounts().catch(() => []),
    window.steamtv.music.sources().catch(() => []),
    window.steamtv.claude.status().catch(() => null),
    window.steamtv.consoles.status().catch(() => null)
  ])
  const videoFolders = folders.filter((f) => !f.builtIn).length
  const songs = sources.reduce((n, s) => n + (s.included ? s.songs : 0), 0)
  const videos = [videoFolders && plural(videoFolders, 'folder'), ...accounts.map((a) => a.serverName)].filter(Boolean)
  return {
    welcome: location.place ? `Weather for ${location.place}` : null,
    art: settings.steamGridDbKeyHint ? 'SteamGridDB connected' : null,
    consoles: consolesReady(consoles),
    video: videos.length ? videos.join(' · ') : null,
    music: songs ? `${plural(songs, 'song')} in your library` : null,
    claude: claude?.installed && claude.signedIn ? 'Claude Code is signed in' : null
  }
}

export function Onboarding() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // After the intro, so it isn't hidden behind it; once, on a new install.
    Promise.all([window.steamtv.welcome.seen(), introDone]).then(([seen]) => setOpen(!seen))
    const show = (): void => setOpen(true)
    window.addEventListener(OPEN_ONBOARDING_EVENT, show)
    return () => window.removeEventListener(OPEN_ONBOARDING_EVENT, show)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    void window.steamtv.welcome.done()
    // Its art slide stands in for the first-launch SteamGridDB window.
    void window.steamtv.setSteamGridDbAsked()
    requestAnimationFrame(focusDefault)
  }, [])

  return open ? <Slides onClose={close} /> : null
}

function Slides({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [over, setOver] = useState<Over>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const slide = SLIDES[at]
  const last = at === SLIDES.length - 1

  const recheck = useCallback(() => void readStatus().then(setStatus), [])
  useEffect(() => {
    recheck()
    window.addEventListener(WEATHER_CHANGED_EVENT, recheck)
    return () => window.removeEventListener(WEATHER_CHANGED_EVENT, recheck)
  }, [recheck])

  // B: back a slide; on the first, Set up later.
  useTrapClose(() => (at === 0 ? onClose() : setAt(at - 1)), over === null)

  // The cursor on the slide's first button, as it shows and when a window over it closes.
  useEffect(() => {
    if (over) return
    const first = panel.current?.querySelector<HTMLElement>('.onboarding-body [data-focusable], .onboarding-nav [data-focusable]')
    if (first) requestAnimationFrame(() => focus(first))
  }, [at, over])

  const back = useCallback(() => {
    setOver(null)
    recheck()
  }, [recheck])

  const connected = status?.[slide] ?? null

  return (
    <>
      <div className={`dialog-backdrop onboarding${over === 'terminal' ? ' behind' : ''}`}>
        <div className="dialog-panel onboarding-panel" ref={panel} {...(over ? {} : { 'data-focus-trap': '' })}>
          <div className="onboarding-head">
            <ol className="onboarding-dots" aria-label={`${at + 1} of ${SLIDES.length}`}>
              {SLIDES.map((s, i) => (
                <li key={s} className={`${i === at ? 'here' : ''}${status?.[s] ? ' done' : ''}`} />
              ))}
            </ol>
            <p className={`onboarding-status${connected ? ' connected' : ''}`}>{connected ?? (slide === 'welcome' ? 'Welcome' : 'Not set up yet')}</p>
          </div>
          <div className="onboarding-body">
            {slide === 'welcome' && <WelcomeSlide onPlace={() => setOver('location')} />}
            {slide === 'art' && <ArtSlide connected={!!connected} onKey={() => setOver('key')} />}
            {slide === 'consoles' && <ConsolesSlide onChoose={() => setOver('folder-games')} />}
            {slide === 'video' && <VideoSlide onShare={() => setOver('share-video')} onFolder={() => setOver('folder-video')} onChange={recheck} />}
            {slide === 'music' && <MusicSlide onShare={() => setOver('share-music')} onPhone={() => setOver('phone')} onCopy={() => setOver('copy-music')} />}
            {slide === 'claude' && <ClaudeSlide onInstall={() => setOver('terminal')} onInstalled={back} onReady={recheck} closing={onClose} />}
          </div>
          {/* Close on the left (anything skipped is in Settings → Help); Back and Next together on the right. */}
          <div className="setting-list onboarding-nav">
            {!last && <Row label="Close" onSelect={onClose} />}
            <span className="onboarding-nav-gap" />
            {at > 0 && <Row label="Back" onSelect={() => setAt(at - 1)} />}
            <Row label={last ? 'Done' : 'Next'} onSelect={last ? onClose : () => setAt(at + 1)} />
          </div>
        </div>
      </div>
      {over === 'location' && (
        <OverStage>
          <LocationDialog onClose={back} />
        </OverStage>
      )}
      {over === 'key' && <KeyWindow onClose={back} />}
      {over === 'folder-games' && (
        <OverStage>
          <FolderPicker onClose={back} />
        </OverStage>
      )}
      {over === 'share-video' && (
        <OverStage>
          <AddShare video onClose={back} />
        </OverStage>
      )}
      {over === 'share-music' && (
        <OverStage>
          <AddShare onClose={back} />
        </OverStage>
      )}
      {over === 'phone' && (
        <OverStage>
          <PhoneUpload onClose={back} />
        </OverStage>
      )}
      {over === 'folder-video' && (
        <OverStage>
          <FilePicker
            title="Add a folder of videos"
            kind="video"
            folders
            folderRow={{ label: (name) => `Add “${name}”`, detail: 'Its videos, and those in the folders inside it' }}
            add={async (entry) => {
              if (entry.kind === 'file') throw new Error('Pick a folder: open it, then choose Add at the top')
              await window.steamtv.media.addLocalFolder(entry.path)
              window.dispatchEvent(new Event(HOME_CHANGED_EVENT))
              refreshTabs()
              toast(`Added ${entry.name}: its videos are in the Video tab`)
              back()
            }}
            onClose={back}
          />
        </OverStage>
      )}
      {over === 'copy-music' && (
        <OverStage>
          <FilePicker
            title="Copy music to this TV"
            kind="audio"
            folders
            add={async (entry) => {
              await window.steamtv.music.copyMusic(entry.path)
              toast(`Copied ${entry.name.replace(/\.[^.]+$/, '')} to this TV: it'll be in your library in a moment`)
              back()
            }}
            onClose={back}
          />
        </OverStage>
      )}
    </>
  )
}

function Row({ label, detail, onSelect }: { label: string; detail?: string; onSelect: () => void }) {
  return (
    <button className="setting-row" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={(event) => (onSelect(), event.currentTarget.blur())}>
      <span className="setting-name display">{label}</span>
      {detail && <span className="setting-detail">{detail}</span>}
    </button>
  )
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="onboarding-title display">{title}</h2>
      <p className="dialog-message onboarding-message">{children}</p>
    </>
  )
}

/** 1. Welcome: what pistonTV is, getting around, and the weather's place. */
function WelcomeSlide({ onPlace }: { onPlace: () => void }) {
  const family = useControllerFamily()
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  const [location, setLocation] = useState<LocationSettings | null>(null)
  useEffect(() => {
    window.steamtv.getSettings().then((s) => setControls(s.controls))
    const load = (): void => void window.steamtv.location.get().then(setLocation)
    load()
    window.addEventListener(WEATHER_CHANGED_EVENT, load)
    return () => window.removeEventListener(WEATHER_CHANGED_EVENT, load)
  }, [])
  const key = (action: ControlAction): ReactNode => <ButtonIcon button={controls[action]} family={family} />
  const row = (keys: ReactNode, text: string) => (
    <li className="welcome-row">
      <span className="welcome-keys">{keys}</span>
      <span>{text}</span>
    </li>
  )
  return (
    <>
      <Heading title="Welcome to pistonTV">
        Your games, consoles, films and music, together on the TV and all run from the controller. A few minutes here sets up the rest.
      </Heading>
      <ul className="welcome-list onboarding-controls">
        {row(<DpadIcon />, 'Move (the left stick works too)')}
        {row(key('select'), 'Open what’s highlighted')}
        {row(key('back'), 'Go back')}
        {row(<>{key('previousTab')}{key('nextTab')}</>, 'Switch tabs')}
        {row(key('controlsGuide'), 'What each button does, any time')}
      </ul>
      <div className="setting-list">
        <Row
          label={location?.place ? `Weather: ${location.place}` : 'Choose where you are'}
          detail={location?.place ? (location.chosen ? 'Change the place' : 'Going by your internet connection: change it?') : 'For the weather in the corner'}
          onSelect={onPlace}
        />
      </div>
    </>
  )
}

/** 2. Art for your games: a SteamGridDB key (a free account), got on a phone from the QR code. */
function ArtSlide({ connected, onKey }: { connected: boolean; onKey: () => void }) {
  const { url, steps } = KEY_SERVICES.steamgriddb
  return (
    <>
      <Heading title="Art for your games">
        pistonTV gets covers, logos and wide banners for your games and apps from SteamGridDB. Its key is free and takes a minute: get it on your phone, then type it in here.
      </Heading>
      <KeyHelp url={url} steps={steps} />
      <div className="setting-list">
        <Row label={connected ? 'Change the API key' : 'Add API key'} detail="Free from SteamGridDB" onSelect={onKey} />
      </div>
    </>
  )
}

/** The key typed on pistonTV's keyboard, as Settings → Artwork does. */
function KeyWindow({ onClose }: { onClose: () => void }) {
  return (
    <OnScreenKeyboard
      title="SteamGridDB API key"
      prompt="Type your SteamGridDB API key"
      onDone={(text) => {
        const trimmed = text.trim()
        if (!trimmed) return onClose()
        void window.steamtv.setSteamGridDbKey(trimmed).then(() => {
          toast('SteamGridDB key saved: art is on its way')
          onClose()
        })
      }}
      onCancel={onClose}
    />
  )
}

/** 3. Your consoles (Henry 2026-12-13): the games folder EmuDeck made (or one chosen), what's in it, and EmuDeck if it isn't here. */
function ConsolesSlide({ onChoose }: { onChoose: () => void }) {
  return (
    <>
      <Heading title="Your consoles">
        Each console gets its own tab once it has games and its emulator. EmuDeck sets both up; pistonTV finds its folder, or choose your own.
      </Heading>
      <ConsoleSetup onChoose={onChoose} list={false} />
    </>
  )
}

/** 4. Your videos: a network share, a folder (a drive, this TV), or an Emby or Jellyfin server. */
function VideoSlide({ onShare, onFolder, onChange }: { onShare: () => void; onFolder: () => void; onChange: () => void }) {
  // A server signed in to (from the embedded rows) changes the badge.
  useEffect(() => {
    window.addEventListener(HOME_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(HOME_CHANGED_EVENT, onChange)
  }, [onChange])
  return (
    <>
      <Heading title="Your videos">
        Films and shows from another computer or a NAS, a drive, or your Emby or Jellyfin server: they all show up in the Video tab.
      </Heading>
      <div className="setting-list">
        <Row label="Add a network share" detail="Sign in to a computer or NAS on your network" onSelect={onShare} />
        <Row label="Add a folder" detail="On this TV, a USB drive or SD card" onSelect={onFolder} />
      </div>
      <MediaServerSettings
        heading="Emby & Jellyfin"
        help={<p className="settings-help">Have a media server? Sign in and its films and shows are in the Video tab, with what you’ve watched remembered.</p>}
      />
    </>
  )
}

/** 5. Your music: a network share, songs sent from a phone, or copied from a drive. */
function MusicSlide({ onShare, onPhone, onCopy }: { onShare: () => void; onPhone: () => void; onCopy: () => void }) {
  return (
    <>
      <Heading title="Your music">
        Your own music, in the Music tab and playing behind everything. Point pistonTV at where it lives, or bring some over.
      </Heading>
      <div className="setting-list">
        <Row label="Add a network share" detail="Music on another computer or a NAS" onSelect={onShare} />
        <Row label="Send from your phone" detail="Scan a code, then pick songs on your phone" onSelect={onPhone} />
        <Row label="Copy from a USB drive or SD card" detail="A song, an album or a whole folder" onSelect={onCopy} />
      </div>
    </>
  )
}

/**
 * 5. Claude: installed (Anthropic's installer, run in the Terminal for you to watch), signed in
 * (a QR code to sign in on your phone), then ready to talk to.
 */
function ClaudeSlide({ onInstall, onInstalled, onReady, closing }: { onInstall: () => void; onInstalled: () => void; onReady: () => void; closing: () => void }) {
  const [claude, setClaude] = useState<ClaudeStatus | null>(null)
  /** The installer: running in the Terminal, finished well (the Terminal closes itself), or not. */
  const [installing, setInstalling] = useState<'running' | 'done' | 'failed' | null>(null)
  const [login, setLogin] = useState<ClaudeLoginState | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const talk = useRef<HTMLButtonElement>(null)

  const check = useCallback(() => void window.steamtv.claude.status().then(setClaude), [])
  useEffect(() => check(), [check])
  // Checked (it says Checking… first): the cursor on what to do here, not on Done.
  const placed = useRef(false)
  useEffect(() => {
    if (!claude || placed.current) return
    placed.current = true
    const first = document.querySelector<HTMLElement>('.onboarding-body [data-focusable]')
    if (first) requestAnimationFrame(() => focus(first))
  }, [claude])

  // Signing in: the phone's QR code, then done.
  useEffect(() => {
    const off = window.steamtv.claude.onLogin((state) => {
      setLogin(state)
      if (state.phase === 'waiting')
        QRCode.toDataURL(state.url, { margin: 1, width: 300, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
          .then(setQr)
          .catch(() => setQr(null))
      if (state.phase === 'done') {
        toast('Signed in to Claude')
        check()
        onReady()
      }
    })
    return () => {
      off()
      window.steamtv.claude.cancelSignIn()
    }
  }, [check, onReady])

  // The installer in the Terminal: its last line says how it ended. Done well, back here after a moment.
  const running = installing === 'running'
  useEffect(() => {
    if (!running) return
    let seen = ''
    let timer: ReturnType<typeof setTimeout> | null = null
    const offData = window.steamtv.terminal.onData((text) => {
      seen = (seen + text).slice(-4000)
      const done = INSTALL_DONE.exec(seen.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''))
      if (!done || timer) return
      // Done well: a moment to read the installer's last words, then back here. Not: left open to read.
      if (done[1] === '0') timer = setTimeout(() => window.dispatchEvent(new Event(TERMINAL_CLOSE_EVENT)), 1500)
      seen = ''
      setInstalling(done[1] === '0' ? 'done' : 'failed')
    })
    return () => offData()
  }, [running])
  // The Terminal closed (by itself, or B), finished or not: this slide again, checked afresh.
  useEffect(() => {
    if (!installing) return
    const closed = (): void => {
      setInstalling((s) => (s === 'failed' ? 'failed' : null))
      check()
      onInstalled()
    }
    window.addEventListener(TERMINAL_CLOSED_EVENT, closed)
    return () => window.removeEventListener(TERMINAL_CLOSED_EVENT, closed)
  }, [installing, check, onInstalled])

  const install = (event: React.MouseEvent<HTMLButtonElement>): void => {
    setInstalling('running')
    onInstall()
    openTerminal(event.currentTarget, INSTALL_RUN)
  }

  if (!claude) return <Heading title="Claude">Checking whether Claude Code is on this TV…</Heading>

  if (!claude.installed)
    return (
      <>
        <Heading title="Talk to Claude">
          Claude Code on this TV: ask it anything out loud, let it search your library by what you mean, and have it fix pistonTV for you. It runs Anthropic’s
          installer in the Terminal, where you can watch it work:
        </Heading>
        <code className="onboarding-command">{INSTALL_CLAUDE}</code>
        {installing === 'failed' && <p className="add-share-error">The installer didn’t finish. Its message is in the Terminal: try again, or check the TV’s internet connection.</p>}
        <div className="setting-list">
          <button className="setting-row" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={install}>
            <span className="setting-name display">{installing === 'failed' ? 'Try again' : 'Install Claude Code'}</span>
            <span className="setting-detail">Needs a Claude account whose plan includes Claude Code</span>
          </button>
        </div>
      </>
    )

  if (!claude.signedIn)
    return (
      <>
        <Heading title="Sign in to Claude">Claude Code is installed. Sign in once with your phone and it’s ready.</Heading>
        {login && login.phase !== 'done' ? (
          <div className="claude-signin onboarding-signin">
            <div className="claude-qr">{qr && login.phase !== 'failed' ? <img src={qr} alt="" /> : <span className="claude-dots" />}</div>
            <div className="claude-signin-text">
              {login.phase === 'failed' ? (
                <p>{login.message}</p>
              ) : login.phase === 'checking' ? (
                <p>Checking the code…</p>
              ) : (
                <ol>
                  <li>Scan the code with your phone (on the same Wi-Fi as this TV).</li>
                  <li>Sign in with your Claude account and copy the code it shows.</li>
                  <li>Paste it on your phone and tap Finish.</li>
                </ol>
              )}
            </div>
          </div>
        ) : null}
        <div className="setting-list">
          <Row
            label={login ? 'Start again' : 'Sign in with my phone'}
            detail="A QR code to scan"
            onSelect={() => {
              setLogin(null)
              setQr(null)
              window.steamtv.claude.signIn()
            }}
          />
        </div>
      </>
    )

  return (
    <>
      <Heading title="Claude’s ready">Open Claude from the Apps tab any time, or say what you’re looking for in voice search.</Heading>
      <div className="setting-list">
        <button
          ref={talk}
          className="setting-row"
          tabIndex={-1}
          data-focusable=""
          data-select-sound="move"
          onClick={() => {
            closing()
            // Over Home, once this has gone.
            requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(CLAUDE_EVENT, { detail: document.body })))
          }}
        >
          <span className="setting-name display">Talk to Claude</span>
          <span className="setting-detail">Finishes setting up, and opens Claude</span>
        </button>
      </div>
    </>
  )
}
