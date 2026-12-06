import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { buttonName, DEFAULT_CONTROLS, type ControlAction, type Controls, DEFAULT_COMBOS, type Combos } from '../../../shared/controls'
import type { LocationSettings } from '../../../shared/types'
import { focus, focusDefault, useTrapClose } from '../input/focus'
import { ButtonIcon, DpadIcon, useControllerFamily } from './ButtonIcon'
import { LocationDialog, WEATHER_CHANGED_EVENT } from './LocationDialog'
import { introDone } from './Intro'

// The welcome tour: shown once, the first time pistonTV starts, and again from
// Settings → General. A goes on, B goes back; the last step checks the weather's place.

/** Settings fires this to show the tour again. */
export const OPEN_WELCOME_EVENT = 'steamtv:open-welcome'

/** The welcome tour has closed (the first-launch key window waits for it, KeyPrompt.tsx). */
export const WELCOME_CLOSED_EVENT = 'steamtv:welcome-closed'

export function Welcome() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // After the intro, so the tour isn't hidden behind it.
    Promise.all([window.steamtv.welcome.seen(), introDone]).then(([seen]) => setOpen(!seen))
    const show = (): void => setOpen(true)
    window.addEventListener(OPEN_WELCOME_EVENT, show)
    return () => window.removeEventListener(OPEN_WELCOME_EVENT, show)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    void window.steamtv.welcome.done()
    focusDefault()
    window.dispatchEvent(new Event(WELCOME_CLOSED_EVENT))
  }, [])

  return open ? <Tour onClose={close} /> : null
}

function Row({ keys, children }: { keys: ReactNode; children: ReactNode }) {
  return (
    <li className="welcome-row">
      <span className="welcome-keys">{keys}</span>
      <span>{children}</span>
    </li>
  )
}

function Tour({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  const [combos, setCombos] = useState<Combos>(DEFAULT_COMBOS)
  const [location, setLocation] = useState<LocationSettings | null>(null)
  const [picking, setPicking] = useState(false)
  const family = useControllerFamily()

  useEffect(() => {
    window.steamtv.getSettings().then((s) => {
      setControls(s.controls)
      setCombos(s.combos ?? DEFAULT_COMBOS)
    })
    const load = (): void => {
      window.steamtv.location.get().then(setLocation)
    }
    load()
    window.addEventListener(WEATHER_CHANGED_EVENT, load)
    return () => window.removeEventListener(WEATHER_CHANGED_EVENT, load)
  }, [])

  const key = (action: ControlAction): ReactNode => <ButtonIcon button={controls[action]} family={family} />

  const steps: { title: string; body: ReactNode }[] = [
    {
      title: 'Welcome to pistonTV',
      body: (
        <p className="dialog-message">
          Your Steam games, consoles and streaming apps, together on the TV and all run from the controller. Here’s how to
          get around; it takes a minute.
        </p>
      )
    },
    {
      title: 'Getting around',
      body: (
        <ul className="welcome-list">
          <Row keys={<DpadIcon />}>Move (the left stick works too)</Row>
          <Row keys={key('select')}>Open what’s highlighted</Row>
          <Row keys={key('back')}>Go back</Row>
          <Row keys={<>{key('previousTab')}{key('nextTab')}</>}>Switch tabs</Row>
          <Row keys={key('sideBar')}>Show or hide a tab’s list of games</Row>
          <Row keys={key('controlsGuide')}>What each button does</Row>
          <Row keys={key('settings')}>Settings</Row>
          <Row keys={<><ButtonIcon button={combos.soundOff[0]} family={family} /><ButtonIcon button={combos.soundOff[1]} family={family} /></>}>Press both together to turn the sound off or on</Row>
        </ul>
      )
    },
    {
      title: 'On a game',
      body: (
        <ul className="welcome-list">
          <Row keys={key('favorite')}>Add it to Favorites, or take it off</Row>
          <Row keys={key('playlist')}>Add it to a playlist, or take it out</Row>
          <Row keys={<><ButtonIcon button={combos.closeApp[0]} family={family} /><ButtonIcon button={combos.closeApp[1]} family={family} /></>}>
            Hold both while playing to close it and come back here
          </Row>
        </ul>
      )
    },
    {
      title: 'Your apps',
      body: (
        <p className="dialog-message">
          Streaming apps you haven’t set up yet are dimmed in the Apps tab: press {buttonName(controls.select, family)} on one and
          pistonTV sets it up. Backdrops, music, the screensaver and the buttons are all in Settings.
        </p>
      )
    },
    {
      title: 'Weather',
      body: (
        <p className="dialog-message">
          {location?.place
            ? `The weather is for ${location.place}${location.chosen ? '' : ', going by your internet connection'}. Is that right?`
            : 'pistonTV couldn’t tell where you are yet. Choose a place to see the weather.'}
        </p>
      )
    }
  ]
  const last = step === steps.length - 1

  // B: back a step; on the first, close.
  useTrapClose(() => (step === 0 ? onClose() : setStep(step - 1)), !picking)

  useEffect(() => {
    if (picking) return
    const first = panel.current?.querySelector<HTMLElement>('[data-focusable]')
    if (first) focus(first)
  }, [step, picking])

  const closePicker = useCallback(() => setPicking(false), [])
  // One window at a time holds the cursor: the tour steps aside while a place is picked.
  if (picking) return <LocationDialog onClose={closePicker} />

  const action = (label: string, onClick: () => void, detail?: string) => (
    <button className="setting-row" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={onClick}>
      <span className="setting-name display">{label}</span>
      {detail && <span className="setting-detail">{detail}</span>}
    </button>
  )

  return (
    <div className="dialog-backdrop">
      <div className="dialog-panel welcome-panel" ref={panel} data-focus-trap="">
        <p className="welcome-step">
          {step + 1} of {steps.length}
        </p>
        <h2 className="section-label display">{steps[step].title}</h2>
        {steps[step].body}
        <div className="setting-list">
          {last ? (
            <>
              {action(location?.place ? 'Yes, all done' : 'Skip for now', onClose)}
              {action('Choose a place', () => setPicking(true))}
            </>
          ) : (
            action(step === 0 ? 'Show me' : 'Next', () => setStep(step + 1), step > 0 ? `${buttonName(controls.back, family)} to go back` : undefined)
          )}
        </div>
      </div>
    </div>
  )
}
