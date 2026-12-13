import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import type { MediaItem, RecentItem } from '../../../shared/types'
import { openMedia } from '../components/MediaPoster'
import { DpadIcon } from '../components/ButtonIcon'
import type { ToolbarMenu } from '../components/LibraryToolbar'
import { type Direction, focus, OWN_DIRECTION_EVENT, SIDE_BAR_EVENT, TRAP_SIDE_BAR_EVENT, useTrapClose } from '../input/focus'
import { play } from '../input/sounds'
import { startLaunch } from '../launch'
import { type BoardMedia, BoxStage, preloadCovers } from '../components/BoxStage'
import { hasBlankSleeves } from '../components/keepCase'
import { flipTabStickers, flipTabView, type TabLayout, useCoverStickers, useListArt } from '../theme'
import { useDetailsState } from '../components/Spotlight'
import { shelfFactsOf } from '../components/spotlightParts'
import { ConsoleSpin } from '../background/ConsoleSpin'

// List view (Settings → Theme → Layout → List; docs/list-view-plan.md), after ES-DE's Alpha
// theme: the selected entry is always the big title, with nothing above it and no highlight
// (being the title is being selected); its facts under it; the next few as plain names below; the
// count at the foot; its case (and a game's video board) floating on the right. Up and down change
// the entry; the title is the one focused element, standing for whichever is selected, so A, Y, X
// and Start act on it as on a card. Shared by the tabs (Henry: cohesive): each passes a hook that
// describes its selected entry (useGameSelected, useMediaSelected).

/** The names after the title (Henry: at least five). */
const UPCOMING = 5
/** The names' rows: where the first is, and how far apart. */
/** Where the names start, fixed (Henry): set for the tallest case, a two-line title over two lines
    of facts, 56px below them as the title is 56px below the header (262 + 2 × 101.5 title + 22 +
    2 × 38.4 facts + 56). Anything shorter leaves more room. */
const ROW_TOP = 620
/** Five names reaching down to just above the count (Henry). */
const ROW_GAP = 78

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

/** What a tab says about its selected entry. */
export interface ListSelected {
  /** Its line of facts under the title. */
  facts: string[]
  /** The picture on the 3D case, if one shows. */
  cover?: string
  /** No cover: a blank case, not none (a game's, in the layouts with a case). */
  blankCase?: boolean
  /** The kind of case (its depth: a console's id, 'media' a DVD case). */
  caseKind: string
  /** The video board's picture, or none. */
  media: BoardMedia | null
  /** The board alone, larger (Game art: Video or Screenshot). */
  soloBoard: boolean
  /** The console's scene even with no clip (Game art: Box art and video): the screenshot on its TV instead. */
  tvScene?: boolean
  /** The game's release year (which arcade cabinet its clip plays on). */
  year?: number
  /** Its logo (ES-DE's marquee): an arcade game's, lit in its cabinet's sign. */
  marquee?: string
  /** The TV scene without its console (Game art: Screenshot). */
  noConsole?: boolean
  /** The attributes Y, X and Start act on (as on its card). */
  attrs: Record<string, string>
  /** A: what its card does (the title stands in for its card: windows open from it). */
  open: (from: HTMLElement) => void
}

/** An entry in the list: a game, a film, an episode. */
interface Entry {
  id: string
  title: string
  favorite?: boolean
}

interface Props<T extends Entry> {
  /** Tab and list, for remembering the place. */
  placeKey: string
  items: T[]
  /** Describes the selected entry (a hook: it may ask for details). */
  useSelected: (item: T | null) => ListSelected
  /** A stable key per entry (ids can repeat across a tab's sources). */
  keyOf?: (item: T) => string
  /** Pictures to load ahead for an entry (the cases either side). */
  coverOf?: (item: T) => string | undefined
  /** The count's first icon (the games' pad; a film strip for videos). */
  countIcon?: ReactNode
  /** Near the end of what's loaded (a library's next page). */
  onNearEnd?: () => void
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
  /** What stands on the right instead of the case (More: the console itself, turning). */
  art?: (item: T | null, hidden: boolean) => ReactNode
  /** No favourites' count (More: its tabs can't be favourites). */
  noFavorites?: boolean
  /** The tab whose layout the Filters panel's View flips back to Sections (Henry 2026-12-13); none: no View. */
  viewTab?: string
  /** A game tab, its cases games' covers: its Filters panel offers Stickers. */
  gameCovers?: boolean
}

const STICKER_OPTIONS = [
  { id: 'on', name: 'On' },
  { id: 'off', name: 'Off' }
]

const VIEW_OPTIONS = [
  { id: 'sections', name: 'Sections' },
  { id: 'list', name: 'List' }
]

const PAD_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 8h10a5 5 0 0 1 4.9 6l-.6 3a2.6 2.6 0 0 1-4.6 1.1L15 16H9l-1.7 2.1a2.6 2.6 0 0 1-4.6-1.1l-.6-3A5 5 0 0 1 7 8Zm0 3v1.5H5.5V14H7v1.5h1.5V14H10v-1.5H8.5V11H7Zm9.5.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm2.5 1.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
  </svg>
)

export function ListView<T extends Entry>({ placeKey, tab, items, logo, consoleName, empty, lists, list, onList, menus: ownMenus, viewTab, gameCovers, useSelected, keyOf = (i) => i.id, coverOf, countIcon = PAD_ICON, onNearEnd, art, noFavorites }: Props<T>) {
  // The Filters panel ends with the tab's View: List (this) or Sections, for this tab alone.
  // …and its Stickers, on games' own covers (Henry 2026-12-13), for this tab alone.
  const stickers = useCoverStickers(viewTab ?? tab)
  const menus: ToolbarMenu[] = viewTab
    ? [
        ...ownMenus,
        ...(gameCovers ? [{ id: 'stickers', label: 'Stickers', value: stickers ? 'on' : 'off', options: STICKER_OPTIONS, onPick: (id: string) => flipTabStickers(viewTab, id === 'on') }] : []),
        { id: 'view', label: 'View', value: 'list', options: VIEW_OPTIONS, onPick: (id) => flipTabView(viewTab, id as TabLayout) }
      ]
    : ownMenus
  const [index, setIndex] = useState(() => Math.min(places.get(placeKey) ?? 0, Math.max(0, items.length - 1)))
  const at = Math.min(index, Math.max(0, items.length - 1))
  const item = items[at] ?? null
  const selected = useSelected(item)
  const title = useRef<HTMLButtonElement>(null)
  const [owning, setOwning] = useState(false)
  // The TV scene in (BoxStage): the console's in it, so its turning model here goes.
  const [inScene, setInScene] = useState(false)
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
    if (coverOf) preloadCovers([items[at + 1], items[at - 1], items[at + 2]].map((i) => i && coverOf(i)))
    if (onNearEnd && at >= items.length - 10) onNearEnd()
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
      // No filters (More): right does nothing, rather than bring out an empty panel.
      if (direction === 'right') return menus.length ? openPanel('filters') : undefined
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
  }, [owning, at, items.length, menus.length])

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

  // The names in motion: every name near the cursor is one element, kept as the cursor moves,
  // sliding a row at a time; the title above crossfades to the new game.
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
          {/* Put away while the TV scene shows the console itself (Henry 2026-12-12); back without a clip. */}
          <ConsoleSpin tab={tab} className={`side-bar-model list-model${inScene ? ' in-scene' : ''}`} />
        </div>
        <div className="list-head">
          <button
            ref={title}
            className="list-title"
            tabIndex={-1}
            data-focusable=""
            data-focus-default=""
            {...selected.attrs}
            aria-label={item.title}
            onFocus={() => setOwning(true)}
            onBlur={() => setOwning(false)}
            onClick={(event) => selected.open(event.currentTarget)}
          >
            {/* Keyed, so a new entry's name fades in; the button itself stays (it has the cursor). */}
            <span key={keyOf(item)}>{item.title}</span>
          </button>
          <div className="list-about" key={`about-${keyOf(item)}`}>
            {/* Each fact whole: a long line breaks between them, never inside one. No console: its logo is right above (Henry). */}
            <p className="list-facts">
              {/* A favourite says so first, in gold (Henry 2026-12-13: list view had no way to tell). */}
              {item.favorite && (
                <span>
                  <span className="list-fact list-favorite">★ Favourite</span>
                  {selected.facts.length > 0 && <span className="list-fact-dot">{"  ·  "}</span>}
                </span>
              )}
              {selected.facts.map((fact, i) => (
                <span key={i}>
                  {i > 0 && <span className="list-fact-dot">{"  ·  "}</span>}
                  <span className="list-fact">{fact}</span>
                </span>
              ))}
            </p>
          </div>
        </div>
        {/* A 1px line between the title's facts and the names (Henry). */}
        <div className="list-rule" aria-hidden="true" />
        <ol className="list-names" aria-label="Next">
          {near.map((next, n) => {
            const d = from + n - at
            // The rows slide a row at a time; the one leaving the top fades where it goes (Henry: the
            // title rising into place was distracting), and the title itself crossfades.
            const y = ROW_TOP + (Math.max(0, Math.min(d, UPCOMING + 1)) - 1) * ROW_GAP
            const style = { transform: `translateY(${y}px)` } as CSSProperties
            return (
              <li key={keyOf(next)} className="list-name" data-d={d < 0 ? 'past' : d === 0 ? 'title' : d > UPCOMING ? 'next' : 'row'} style={style}>
                {next.title}
                {next.favorite && (
                  <span className="list-name-star" aria-label="Favourite">
                    ★
                  </span>
                )}
              </li>
            )
          })}
        </ol>
        <p className="list-count">
          {countIcon}
          {items.length}
          {!noFavorites && (
            <>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
              </svg>
              {favorites}
            </>
          )}
          <span className="list-hint">
            <DpadIcon leftRight /> {menus.length ? 'Lists and filters' : 'Lists'}
          </span>
        </p>
      </div>
      {/* The box and the video board, floating in 3D (BoxStage): put away while a panel's out. */}
      <div className="list-art">
        {art ? art(item, !!panel) : (
          <BoxStage cover={selected.cover} blankCase={selected.blankCase} title={item?.title} platform={selected.caseKind} year={selected.year} marquee={selected.marquee} noConsole={selected.noConsole} stickers={stickers} media={selected.media} soloBoard={selected.soloBoard} tvScene={selected.tvScene}
            hidden={!!panel}
            onScene={setInScene}
          />
        )}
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
 * The video board's picture (drawn by BoxStage, a rounded case in front of the box's lower left):
 * the game's screenshot (a Steam game, without one: its hero or wide art), then ES-DE's clip. It
 * keeps the last game's picture until the new one's details are in and its still has loaded, so it
 * never blanks or flickers while the cursor moves.
 */
function useBoardMedia(ready: boolean, still: string | undefined, video: string | undefined, snap: boolean, stills?: string[]): BoardMedia | null {
  const [shown, setShown] = useState<BoardMedia | null>(null)
  const many = stills && stills.length > 1 ? stills.join('\n') : ''
  useEffect(() => {
    if (!ready) return
    let live = true
    const swap = (): void => {
      if (live)
        setShown((was) =>
          was?.still === still && was?.video === video && (was?.stills?.join('\n') ?? '') === many ? was : { still, video, snap, ...(many ? { stills: many.split('\n') } : {}) }
        )
    }
    if (!still) return swap()
    const img = new Image()
    img.src = still
    img.decode().then(swap, swap)
    return () => {
      live = false
    }
  }, [ready, still, video, snap, many])
  return shown
}

/**
 * A game's entry: its facts (ES-DE's, as the Shelf's, no console: its logo is above), its case (the
 * real box scan where ES-DE has one, its true shape, else the card's cover), and its video board
 * (Settings → Theme → Game art; none for a game without a clip). A launches it.
 */
export function useGameSelected(item: RecentItem | null): ListSelected {
  const [d, ready] = useDetailsState(item)
  const art = useListArt()
  const media = useBoardMedia(ready, d.screenshot ?? item?.hero ?? item?.wide, d.video, !!d.screenshot)
  // Game art: Screenshot (Henry 2026-12-12): the TV or handheld alone, no case, its screen stepping through all the
  // game's pictures in play; none, the console's commercial plays there instead.
  const shots = d.screenshots?.length ? d.screenshots : d.screenshot ? [d.screenshot] : []
  const shotMedia = useBoardMedia(ready && art === 'screenshot', shots[0], shots.length ? undefined : d.video, shots.length > 0, shots)
  return {
    facts: item ? shelfFactsOf(item, undefined, d) : [],
    cover: art === 'both' || art === 'poster' ? (item?.box ?? item?.cover) : undefined,
    blankCase: !!item && (art === 'both' || art === 'poster'),
    caseKind: item?.platform ?? '',
    // A game without a clip: its screenshot on the TV (Game art: Box art and video), rather than a dark screen.
    media: art === 'poster' ? null : art === 'screenshot' ? shotMedia : media?.video || art === 'both' ? media : null,
    soloBoard: art === 'video',
    tvScene: art === 'both',
    year: item?.year,
    marquee: d.logo,
    noConsole: art === 'screenshot',
    attrs: item ? { 'data-item-id': item.id } : {},
    open: () => item && startLaunch('recent', item.id, item.title, `Can't launch ${item.title}`)
  }
}

/** 52m, 1h 52m. */
function runtime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ''}` : `${minutes}m`
}

// A film's full details (length, genres, age rating), asked for once the cursor rests on it, kept.
const mediaDetails = new Map<string, Promise<MediaItem | null>>()
function useMediaDetails(item: MediaItem | null): MediaItem | null {
  const [found, setFound] = useState<{ key: string; item: MediaItem } | null>(null)
  const key = item ? `${item.source}:${item.id}` : ''
  useEffect(() => {
    if (!item) return
    let live = true
    const timer = setTimeout(() => {
      let asked = mediaDetails.get(key)
      if (!asked) {
        asked = window.steamtv.media.details(item.source, item.id).catch(() => null)
        mediaDetails.set(key, asked)
      }
      void asked.then((d) => live && d && setFound({ key, item: d }))
    }, 150)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [key])
  return found && found.key === key ? found.item : null
}

/**
 * A film's, show's or episode's entry (the Video tab): its facts (an episode's season and number
 * first; the year, length, genres and age rating, from its full details once the cursor rests; how
 * far you've watched), its poster on a DVD case. No clips, so no video board, but a film with no
 * poster shows its still on the board instead (as its card does); Game art → Screenshot: the
 * still alone. A plays it, or opens a show's seasons, as its card does.
 */
export function useMediaSelected(seen: MediaItem | null): ListSelected {
  const art = useListArt()
  const details = useMediaDetails(seen)
  if (!seen) return { facts: [], caseKind: 'media', media: null, soloBoard: false, attrs: {}, open: () => undefined }
  const item: MediaItem = { ...seen, runtimeMinutes: seen.runtimeMinutes ?? details?.runtimeMinutes, genres: seen.genres?.length ? seen.genres : details?.genres, officialRating: seen.officialRating ?? details?.officialRating }
  const year = item.released?.slice(0, 4)
  const facts = [
    item.kind === 'episode' ? item.subtitle : undefined,
    item.kind !== 'episode' ? (year ?? item.subtitle) : undefined,
    item.runtimeMinutes ? runtime(item.runtimeMinutes) : undefined,
    ...(item.genres ?? []).slice(0, 2),
    item.officialRating,
    item.kind === 'series'
      ? item.unwatched
        ? `${item.unwatched} unwatched`
        : 'Watched'
      : item.watched
        ? 'Watched'
        : item.progress > 0
          ? item.remainingMinutes
            ? `${runtime(item.remainingMinutes)} left`
            : `${Math.round(item.progress * 100)}% watched`
          : 'Unwatched'
  ].filter((f): f is string => !!f)
  // The still on the board when asked for (Screenshot). No poster: a blank tape in a stock sleeve (Henry 2026-12-12; was
  // the still standing in), where this build has the sleeves; else the still as before.
  const stillOnBoard = item.wide && (art === 'screenshot' || (!item.cover && !hasBlankSleeves()))
  return {
    facts,
    cover: stillOnBoard ? undefined : item.cover,
    blankCase: !stillOnBoard,
    caseKind: 'media',
    media: stillOnBoard ? { still: item.wide, snap: false } : null,
    soloBoard: !!stillOnBoard,
    attrs: { 'data-item-id': item.id, 'data-media-source': item.source },
    open: () => openMedia(item)
  }
}
