import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RecentItem } from '../../../shared/types'
import { DpadIcon } from '../components/ButtonIcon'
import type { ToolbarMenu } from '../components/LibraryToolbar'
import { type Direction, focus, OWN_DIRECTION_EVENT, SIDE_BAR_EVENT, TRAP_SIDE_BAR_EVENT, useTrapClose } from '../input/focus'
import { play } from '../input/sounds'
import { startLaunch } from '../launch'
import { BoxStage, preloadCovers } from '../components/BoxStage'
import { useDetailsState } from '../components/Spotlight'
import { shelfFactsOf } from '../components/spotlightParts'
import { ConsoleSpin } from '../background/ConsoleSpin'

// List view (Settings → Theme → Game tabs → List; docs/list-view-plan.md), after ES-DE's Alpha
// theme: the selected game is always the big title at the top, with nothing above it and no
// highlight (being the title is being selected); its facts and synopsis under it, as on the Shelf;
// the next few games as plain names below; the count at the foot. The box (and, later, its video)
// on the right. Up and down change the game; the title is the one focused element, standing for
// whichever game is selected, so A, Y, X and Start act on it as on a card.

/** The names after the title (Henry: at least five). */
const UPCOMING = 5
/** The names' rows: where the first is, how far apart, and how much bigger the title is. */
const ROW_GAP = 64
const NAME_SIZE = 32
const TITLE_SIZE = 94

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
  /** The tab, for its console's turning model. */
  tab: string
  /** The console's logo (white), or its name. */
  logo?: string
  consoleName: string
  empty: string
}

export function ListView({ placeKey, tab, items, logo, consoleName, empty, lists, list, onList, menus }: Props) {
  const [index, setIndex] = useState(() => Math.min(places.get(placeKey) ?? 0, Math.max(0, items.length - 1)))
  const at = Math.min(index, Math.max(0, items.length - 1))
  const item = items[at] ?? null
  const [d, ready] = useDetailsState(item)
  const title = useRef<HTMLButtonElement>(null)
  // Where the title's first line sits: the names rising into its place go there.
  const [titleY, setTitleY] = useState(262)
  // Where the names start: as far below the title's facts as the title is below the header (Henry),
  // so a two-line title moves the names down too (they slide there).
  const [rowTop, setRowTop] = useState(480)
  useLayoutEffect(() => {
    const button = title.current
    const head = button?.offsetParent as HTMLElement | null
    const header = head?.parentElement?.querySelector<HTMLElement>('.list-console')
    if (!button || !head || !header) return
    const top = head.offsetTop + button.offsetTop
    setTitleY(top)
    setRowTop(head.offsetTop + head.offsetHeight + (top - (header.offsetTop + header.offsetHeight)))
  })
  const [owning, setOwning] = useState(false)
  /** The panel out: the lists (left) or the filters (right). */
  const [panel, setPanel] = useState<'lists' | 'filters' | null>(null)
  const openPanel = (which: 'lists' | 'filters'): void => {
    play('move')
    setPanel(which)
  }
  // L2 (the left bar's button) brings out the lists' column, as it shows the bar in Sections.
  useEffect(() => {
    const open = (): void => openPanel('lists')
    window.addEventListener(SIDE_BAR_EVENT, open)
    return () => window.removeEventListener(SIDE_BAR_EVENT, open)
  }, [])
  const closePanel = (): void => {
    play('move')
    setPanel(null)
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

  // While the title has the cursor, the directions are the list's: up and down change the game (up
  // from the first goes to the top bar); left brings out the lists, right the filters (Henry).
  useEffect(() => {
    if (!owning) return
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction === 'left') return openPanel('lists')
      if (direction === 'right') return openPanel('filters')
      const step = direction === 'down' ? 1 : -1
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

  const side = (
    <>
      <SidePanel side="left" heading="Lists" open={panel === 'lists'} onClose={closePanel}>
        {(option) =>
          lists.map((l) => (
            <div key={l.id}>
              {l.section && <h4 className="filter-section">{l.section}</h4>}
              {option(l.id, l.name, l.id === list, () => onList(l.id), String(l.count))}
            </div>
          ))
        }
      </SidePanel>
      <SidePanel side="right" heading="Filters" open={panel === 'filters'} onClose={closePanel}>
        {(option) =>
          menus.map((menu) => (
            <section key={menu.id} className="filter-group">
              <h3 className="filter-label">{menu.label}</h3>
              {menu.options.map((o) => option(`${menu.id}:${o.id}`, o.name, o.id === menu.value, () => menu.onPick(o.id)))}
            </section>
          ))
        }
      </SidePanel>
    </>
  )
  if (!item)
    return (
      <div className="list-view">
        <p className="list-empty">{empty}</p>
        {side}
      </div>
    )

  // The names in motion, as Alpha's carousel: every name near the cursor is one element, kept as
  // the cursor moves, sliding between the rows; the next one grows as it rises into the title's
  // place, then hands over to the title (which fades in there), and going back up the title
  // shrinks back down into the list.
  const from = Math.max(0, at - 1)
  const near = items.slice(from, at + UPCOMING + 2)
  const favorites = items.filter((i) => i.favorite).length
  return (
    <div className={`list-view${panel ? ` with-${panel}` : ''}`} {...(owning ? { 'data-own-directions': '' } : {})}>
      {/* Everything on the left, as one: the lists' column pushes it over as it comes out. */}
      <div className="list-main">
        {/* The console's logo, and its model turning slowly beside it (Henry: as one header, leaving
            the space under it open; nothing for a console without a model). */}
        <div className="list-console">
          {logo ? <img src={logo} alt={consoleName} /> : <span className="display">{consoleName}</span>}
          <ConsoleSpin tab={tab} className="side-bar-model list-model" />
        </div>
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
            {/* Each fact whole: a long line breaks between them, never inside one. */}
            <p className="list-facts">
              {shelfFactsOf(item, consoleName, d).map((fact, i) => (
                <span key={i}>
                  {i > 0 && <span className="list-fact-dot">{"  ·  "}</span>}
                  <span className="list-fact">{fact}</span>
                </span>
              ))}
            </p>
          </div>
        </div>
        <ol className="list-names" aria-label="Next">
          {near.map((next, n) => {
            const d = from + n - at
            const y = d <= 0 ? titleY + (d < 0 ? -80 : 0) : rowTop + (Math.min(d, UPCOMING + 1) - 1) * ROW_GAP
            const scale = d <= 0 ? TITLE_SIZE / NAME_SIZE : 1
            const style = { transform: `translateY(${y}px) scale(${scale})` } as CSSProperties
            return (
              <li key={next.id} className="list-name" data-d={d < 0 ? 'past' : d === 0 ? 'title' : d > UPCOMING ? 'next' : 'row'} style={style}>
                {next.title}
              </li>
            )
          })}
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
          <span className="list-hint">
            <DpadIcon leftRight /> Lists and filters
          </span>
        </p>
      </div>
      {/* The box, floating in 3D (BoxStage), and the video frame over its lower left: put away while a panel's out. */}
      <div className="list-art">
        <BoxStage cover={item.cover} platform={item.platform} hidden={!!panel} />
        {!panel && <ListVideo ready={ready} still={d.screenshot ?? item.hero ?? item.wide} video={d.video} snap={!!d.screenshot} />}
      </div>
      {side}
    </div>
  )
}

type Option = (key: string, name: string, on: boolean, pick: () => void, detail?: string) => ReactNode

/**
 * A panel sliding out on the list view's own plane (Henry: no overlay, a 1px line between): the
 * lists on the left (left or L2), pushing the list over; the filters on the right (right). While
 * out, it takes the directions: up and down move through its choices, the way back in (right from
 * the left one, left from the right one) closes it, as B and L2 do. A pick applies at once. Always
 * there, so it slides away as well as out; only focusable (a trap marked data-side-bar, so L2
 * reaches it) while out.
 */
function SidePanel({ side, heading, open, onClose, children }: { side: 'left' | 'right'; heading: string; open: boolean; onClose: () => void; children: (option: Option) => ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useTrapClose(onClose, open)
  useEffect(() => {
    if (!open) return
    window.addEventListener(TRAP_SIDE_BAR_EVENT, onClose)
    return () => window.removeEventListener(TRAP_SIDE_BAR_EVENT, onClose)
  }, [open, onClose])
  // Into view within the panel only: scrollIntoView would scroll the page too, and while the
  // panel's still sliding in from past the edge, that shifted the whole screen sideways.
  const show = (el: HTMLElement): void => {
    focus(el)
    const box = root.current
    if (!box) return
    const top = el.offsetTop
    const bottom = top + el.offsetHeight
    if (top < box.scrollTop) box.scrollTop = top - 12
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 12
  }
  // Into the panel, on the choice that's on, as it comes out.
  useEffect(() => {
    if (!open) return
    const on = root.current?.querySelector<HTMLElement>('.filter-option.on') ?? root.current?.querySelector<HTMLElement>('.filter-option')
    if (on) show(on)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if ((side === 'left' && direction === 'right') || (side === 'right' && direction === 'left')) return onClose()
      if (direction !== 'up' && direction !== 'down') return
      const options = [...(root.current?.querySelectorAll<HTMLElement>('.filter-option') ?? [])]
      const at = options.indexOf(document.activeElement as HTMLElement)
      const next = options[Math.max(0, Math.min(options.length - 1, at + (direction === 'down' ? 1 : -1)))]
      if (next && next !== document.activeElement) {
        play('move')
        show(next)
      }
    }
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    return () => window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
  }, [open, side, onClose])
  const option: Option = (key, name, on, pick, detail) => (
    <button key={key} className={`filter-option${on ? ' on' : ''}`} tabIndex={-1} role="radio" aria-checked={on} {...(open ? { 'data-focusable': '' } : {})} data-select-sound="move" onClick={pick}>
      <span className="radio" aria-hidden="true" />
      <span className="filter-name">{name}</span>
      {detail && <span className="filter-detail">{detail}</span>}
    </button>
  )
  return (
    <div
      className={`filter-panel ${side}${open ? ' open' : ''}`}
      ref={root}
      {...(open ? { 'data-focus-trap': '', 'data-side-bar': '', 'data-own-directions': '' } : { 'aria-hidden': true })}
      role="dialog"
      aria-label={heading}
    >
      <h2 className="filter-heading">{heading}</h2>
      {children(option)}
    </div>
  )
}

/**
 * The video frame, as Alpha's: in front of the box's lower left. The game's screenshot first (a
 * Steam game, without one: its hero or wide art), then ES-DE's clip, muted and looping, fading in
 * over it once it plays. The frame itself stays put while the cursor moves (remounting it each
 * game left it half faded, see-through, when moving fast): it keeps the last game's picture until
 * the new one's details are in, then swaps. Paused while a game's in front. Nothing yet: no frame.
 */
function ListVideo({ ready, still, video, snap }: { ready: boolean; still?: string; video?: string; snap: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [shown, setShown] = useState<{ still?: string; video?: string; snap: boolean } | null>(null)
  const [playing, setPlaying] = useState(false)
  // The new picture's loaded before it's shown (a new src blanks the frame until it loads).
  useEffect(() => {
    if (!ready) return
    let live = true
    const swap = (): void => {
      if (live) setShown((was) => (was?.still === still && was?.video === video ? was : { still, video, snap }))
    }
    if (!still) return swap()
    const img = new Image()
    img.src = still
    img.decode().then(swap, swap)
    return () => {
      live = false
    }
  }, [ready, still, video, snap])
  // A new clip: hidden until it plays.
  useEffect(() => setPlaying(false), [shown?.video])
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
  }, [shown?.video])
  if (!shown || (!shown.still && !shown.video)) return null
  return (
    <div className="list-video" aria-hidden="true">
      {/* A black board in 3D, as the box: the picture on its front, its right and top edges showing. */}
      <div className="list-video-board">
        <div className="list-video-front">
          {shown.still && <img className={`list-video-still${shown.snap ? ' snap' : ''}`} src={shown.still} alt="" />}
          {shown.video && <video ref={ref} className={`list-video-clip${playing ? ' in' : ''}`} src={shown.video} autoPlay muted loop playsInline onPlaying={() => setPlaying(true)} />}
        </div>
        <div className="list-video-side" />
        <div className="list-video-top" />
      </div>
    </div>
  )
}
