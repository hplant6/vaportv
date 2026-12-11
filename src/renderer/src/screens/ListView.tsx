import { useEffect, useRef, useState } from 'react'
import type { RecentItem } from '../../../shared/types'
import { type Direction, focus, OWN_DIRECTION_EVENT } from '../input/focus'
import { play } from '../input/sounds'
import { startLaunch } from '../launch'
import { useDetailsState } from '../components/Spotlight'
import { shelfFactsOf, synopsisOf } from '../components/spotlightParts'

// List view (Settings → Theme → Game tabs → List; docs/list-view-plan.md), after ES-DE's Alpha
// theme: the selected game is always the big title at the top, with nothing above it and no
// highlight (being the title is being selected); its facts and synopsis under it, as on the Shelf;
// the next few games as plain names below; the count at the foot. The box (and, later, its video)
// on the right. Up and down change the game; the title is the one focused element, standing for
// whichever game is selected, so A, Y, X and Start act on it as on a card.

/** The names after the title: as many as Alpha fits under its details. */
const UPCOMING = 3

// Where each list was left, by tab and list: coming back finds the same game.
const places = new Map<string, number>()

// Alpha's own list fonts, from an installed Alpha theme (main: alphaFonts); never shipped with
// pistonTV (Delight's licence forbids it). Without them the CSS falls back to Inter.
let fontsAsked = false
function loadAlphaFonts(): void {
  if (fontsAsked) return
  fontsAsked = true
  window.steamtv.esdeAlphaFonts().then(({ list, count }) => {
    for (const [family, url] of [
      ['Alpha List', list],
      ['Alpha Count', count]
    ] as const) {
      if (!url) continue
      new FontFace(family, `url("${url}")`).load().then(
        (face) => document.fonts.add(face),
        () => undefined
      )
    }
  }, () => undefined)
}

interface Props {
  /** Tab and list, for remembering the place. */
  placeKey: string
  items: RecentItem[]
  /** The console's logo (white), or its name. */
  logo?: string
  consoleName: string
  empty: string
}

export function ListView({ placeKey, items, logo, consoleName, empty }: Props) {
  const [index, setIndex] = useState(() => Math.min(places.get(placeKey) ?? 0, Math.max(0, items.length - 1)))
  const at = Math.min(index, Math.max(0, items.length - 1))
  const item = items[at] ?? null
  const [d] = useDetailsState(item)
  const title = useRef<HTMLButtonElement>(null)
  const [owning, setOwning] = useState(false)

  useEffect(loadAlphaFonts, [])
  useEffect(() => {
    places.set(placeKey, at)
  }, [placeKey, at])
  // Another list (or tab): its own place.
  useEffect(() => {
    setIndex(Math.min(places.get(placeKey) ?? 0, Math.max(0, items.length - 1)))
  }, [placeKey, items.length])

  // While the title has the cursor, up and down are the list's: up from the first goes to the bar.
  useEffect(() => {
    if (!owning) return
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      const step = direction === 'down' ? 1 : direction === 'up' ? -1 : direction === 'right' ? UPCOMING : direction === 'left' ? -UPCOMING : 0
      if (!step) return
      if (direction === 'up' && at === 0) {
        const tab = document.querySelector<HTMLElement>('.nav .nav-tab.active')
        if (tab) focus(tab)
        return
      }
      const next = Math.max(0, Math.min(items.length - 1, at + step))
      if (next === at) return
      play('move')
      setIndex(next)
    }
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    return () => window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
  }, [owning, at, items.length])

  if (!item)
    return (
      <div className="list-view">
        <p className="list-empty">{empty}</p>
      </div>
    )

  const synopsis = synopsisOf(d.description)
  const upcoming = items.slice(at + 1, at + 1 + UPCOMING)
  const favorites = items.filter((i) => i.favorite).length
  return (
    <div className="list-view" {...(owning ? { 'data-own-directions': '' } : {})}>
      <div className="list-console">{logo ? <img src={logo} alt={consoleName} /> : <span className="display">{consoleName}</span>}</div>
      <div className="list-head">
        <button
          ref={title}
          className="list-title"
          tabIndex={-1}
          data-focusable=""
          data-focus-default=""
          data-item-id={item.id}
          aria-label={item.title}
          onFocus={() => setOwning(true)}
          onBlur={() => setOwning(false)}
          onClick={() => startLaunch('recent', item.id, item.title, `Can't launch ${item.title}`)}
        >
          {/* Keyed, so a new game's name fades in; the button itself stays (it has the cursor). */}
          <span key={item.id}>{item.title}</span>
        </button>
        <div className="list-about" key={`about-${item.id}`}>
          <p className="list-facts">{shelfFactsOf(item, consoleName, d).join('  ·  ')}</p>
          {synopsis && <p className="list-synopsis">{synopsis}</p>}
        </div>
      </div>
      <ol className="list-upcoming" aria-label="Next">
        {upcoming.map((next) => (
          <li key={next.id}>{next.title}</li>
        ))}
      </ol>
      <p className="list-count">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 8h10a5 5 0 0 1 4.9 6l-.6 3a2.6 2.6 0 0 1-4.6 1.1L15 16H9l-1.7 2.1a2.6 2.6 0 0 1-4.6-1.1l-.6-3A5 5 0 0 1 7 8Zm0 3v1.5H5.5V14H7v1.5h1.5V14H10v-1.5H8.5V11H7Zm9.5.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm2.5 1.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
        </svg>
        {items.length}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
        </svg>
        {favorites}
      </p>
      {/* The box: flat for now (step 2); the 3D box replaces it (docs/list-view-plan.md, step 4). */}
      <div className="list-media" aria-hidden="true">
        {item.cover && <img className="list-cover" key={item.cover} src={item.cover} alt="" />}
      </div>
    </div>
  )
}
