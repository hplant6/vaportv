import { useEffect, useRef, useState } from 'react'
import { DEFAULT_CONTROLS, type Controls } from '../../../shared/controls'
import type { RecentItem } from '../../../shared/types'
import { ButtonIcon, useControllerFamily } from '../components/ButtonIcon'
import type { ToolbarMenu } from '../components/LibraryToolbar'
import { type Direction, focus, OWN_DIRECTION_EVENT, SIDE_BAR_EVENT, TRAP_SIDE_BAR_EVENT, useTrapClose } from '../input/focus'
import { play } from '../input/sounds'
import { startLaunch } from '../launch'
import { BoxStage, preloadCovers } from '../components/BoxStage'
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

/** A list the Filters panel offers (All games, Recents, Favorites, playlists, Steam's collections, Arcade's boards). */
export interface FilterList {
  id: string
  name: string
  count: number
  /** A heading above it, where a group starts (From Steam, Systems, Playlists). */
  section?: string
}

interface Props {
  /** Tab and list, for remembering the place. */
  placeKey: string
  items: RecentItem[]
  /** The Filters panel (L2): which list, and the Sort and Genre menus. */
  lists: FilterList[]
  list: string
  onList: (id: string) => void
  menus: ToolbarMenu[]
  /** The console's logo (white), or its name. */
  logo?: string
  consoleName: string
  empty: string
}

export function ListView({ placeKey, items, logo, consoleName, empty, lists, list, onList, menus }: Props) {
  const [index, setIndex] = useState(() => Math.min(places.get(placeKey) ?? 0, Math.max(0, items.length - 1)))
  const at = Math.min(index, Math.max(0, items.length - 1))
  const item = items[at] ?? null
  const [d] = useDetailsState(item)
  const title = useRef<HTMLButtonElement>(null)
  const [owning, setOwning] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS)
  const family = useControllerFamily()

  useEffect(() => {
    window.steamtv.getSettings().then((s) => setControls(s.controls))
  }, [])
  // L2 (the left bar's button: there's no bar in List) opens the Filters; in the panel, L2 or B closes it.
  useEffect(() => {
    const open = (): void => {
      play('move')
      setFiltering(true)
    }
    window.addEventListener(SIDE_BAR_EVENT, open)
    return () => window.removeEventListener(SIDE_BAR_EVENT, open)
  }, [])
  const closeFilters = (): void => {
    play('move')
    setFiltering(false)
    requestAnimationFrame(() => title.current && focus(title.current))
  }

  useEffect(() => {
    places.set(placeKey, at)
    // The covers either side, so the next box is ready when the cursor gets there.
    preloadCovers([items[at + 1]?.cover, items[at - 1]?.cover, items[at + 2]?.cover])
  }, [placeKey, at, items])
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

  const panel = filtering && <FilterPanel lists={lists} list={list} onList={onList} menus={menus} onClose={closeFilters} />
  if (!item)
    return (
      <div className="list-view">
        <p className="list-empty">{empty}</p>
        {panel}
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
      <p className="list-hint">
        <ButtonIcon button={controls.sideBar} family={family} /> Filters
      </p>
      {panel}
      {/* The box, floating in 3D (BoxStage), and the video frame over its lower left. */}
      <BoxStage cover={item.cover} platform={item.platform} />
      <ListVideo key={item.id} still={d.screenshot ?? item.hero ?? item.wide} video={d.video} snap={!!d.screenshot} />
    </div>
  )
}

/**
 * The Filters panel, sliding in from the right over the media: which list the tab shows, and the
 * Sort and Genre the left bar's toolbar has in Sections. A pick applies at once; B or L2 closes it
 * (it's a trap marked data-side-bar, so L2 reaches it rather than a bar).
 */
function FilterPanel({ lists, list, onList, menus, onClose }: { lists: FilterList[]; list: string; onList: (id: string) => void; menus: ToolbarMenu[]; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useTrapClose(onClose)
  useEffect(() => {
    window.addEventListener(TRAP_SIDE_BAR_EVENT, onClose)
    return () => window.removeEventListener(TRAP_SIDE_BAR_EVENT, onClose)
  }, [onClose])
  // Into the panel on the list shown.
  useEffect(() => {
    const on = root.current?.querySelector<HTMLElement>('.filter-option.on') ?? root.current?.querySelector<HTMLElement>('.filter-option')
    if (on) focus(on)
  }, [])
  const option = (key: string, name: string, on: boolean, pick: () => void, detail?: string) => (
    <button key={key} className={`filter-option${on ? ' on' : ''}`} tabIndex={-1} role="radio" aria-checked={on} data-focusable="" data-select-sound="move" onClick={pick}>
      <span className="radio" aria-hidden="true" />
      <span className="filter-name">{name}</span>
      {detail && <span className="filter-detail">{detail}</span>}
    </button>
  )
  return (
    <div className="filter-panel" ref={root} data-focus-trap="" data-side-bar="" role="dialog" aria-label="Filters">
      <h2 className="filter-heading display">Filters</h2>
      <section className="filter-group">
        <h3 className="filter-label">Show</h3>
        {lists.map((l) => (
          <div key={l.id}>
            {l.section && <h4 className="filter-section">{l.section}</h4>}
            {option(l.id, l.name, l.id === list, () => onList(l.id), String(l.count))}
          </div>
        ))}
      </section>
      {menus.map((menu) => (
        <section key={menu.id} className="filter-group">
          <h3 className="filter-label">{menu.label}</h3>
          {menu.options.map((o) => option(o.id, o.name, o.id === menu.value, () => menu.onPick(o.id)))}
        </section>
      ))}
    </div>
  )
}

/**
 * The video frame, as Alpha's: in front of the box's lower left. The game's screenshot first (a
 * Steam game, without one: its hero or wide art), then ES-DE's clip, muted and looping, fading in
 * over it once it plays. Paused while a game's in front. No picture at all: no frame.
 */
function ListVideo({ still, video, snap }: { still?: string; video?: string; snap: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const pause = (): void => el.pause()
    const resume = (): void => void el.play().catch(() => undefined)
    window.addEventListener('blur', pause)
    window.addEventListener('focus', resume)
    return () => {
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
    }
  }, [video])
  if (!still && !video) return null
  return (
    <div className="list-video" aria-hidden="true">
      {/* A black board in 3D, as the box: the picture on its front, its right and top edges showing. */}
      <div className="list-video-board">
        <div className="list-video-front">
          {still && <img className={`list-video-still${snap ? ' snap' : ''}`} src={still} alt="" />}
          {video && <video ref={ref} className={`list-video-clip${playing ? ' in' : ''}`} src={video} autoPlay muted loop playsInline onPlaying={() => setPlaying(true)} />}
        </div>
        <div className="list-video-side" />
        <div className="list-video-top" />
      </div>
    </div>
  )
}
