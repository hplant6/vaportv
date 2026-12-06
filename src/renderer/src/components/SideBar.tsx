import { useEffect, useRef, useState } from 'react'
import { LIBRARY_SORTS } from '../../../shared/librarySort'
import type { RecentItem } from '../../../shared/types'
import { ConsoleSpin } from '../background/ConsoleSpin'
import { focus, useTrapClose } from '../input/focus'
import { LivingPanels, SIDE_BAR_PANELS } from './LivingPanels'

/** Each console's logo (white, from the ES-DE Alpha theme's media), by tab id (the More screen's tiles use them too). */
export const LOGOS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/logos/*.svg', { query: '?url', import: 'default', eager: true })).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    url
  ])
)

// A console tab's left bar: the console's logo (or name), the console turning slowly, Sort (a drop-down), and its
// lists (All games, Recents, Favorites, the playlists set to show on this tab, Steam's collections on Steam's, Arcade's systems). The grid beside it shows
// the list the cursor is on, as Settings' pane follows its categories; A steps into the grid,
// and B there comes back. L2 hides the bar, and the grid takes the whole width.

/** One of the bar's lists (of games by default; Media's of films and shows), and what its grid says when it has none. */
export interface SideList<T = RecentItem> {
  id: string
  name: string
  items: T[]
  /** How many there are, when the list loads a page at a time (a big library); else items.length. */
  count?: number
  empty: string
  /** The first of a section (Playlists, Systems): its heading goes above it. */
  section?: string
  /** Not a list of things (Music's + Add music): no count after its name. */
  noCount?: boolean
}

/** A drop-down in the bar besides Sort: its options (the first is "all", shown as off), the one chosen. */
export interface SideMenu {
  id: string
  label: string
  value: string
  options: { id: string; name: string }[]
  onPick: (id: string) => void
}

/** How long the bar takes to slide in or out (app.css: .side-bar's transition). */
export const SLIDE_MS = 675

/** Where the cursor goes from the bar into the grid (the card last on, else the first). */
export const SIDE_GRID_CARDS = '.side-grid [data-focusable]'

export function SideBar({
  tab,
  logo,
  title,
  lists,
  selected,
  open,
  sort,
  sorts = LIBRARY_SORTS,
  switches = [],
  menus = [],
  onSwitch,
  onSort,
  onSelect,
  targetOf,
  onCustomize,
  actions = []
}: {
  /** The tab's id, for its console's logo. */
  tab: string
  /** Another logo to show instead, while it's there (an arcade system's, on its list). */
  logo?: string
  /** The console's name: under its logo for screen readers, or shown if it has none. */
  title: string
  lists: SideList<unknown>[]
  selected: string
  open: boolean
  /** The order in Sort's drop-down; without one, there's no Sort in the bar (a game tab's is above its games). */
  sort?: string
  /** Sort's orders (default: the games'). */
  sorts?: { id: string; name: string }[]
  /** More drop-downs under Sort, as it (Music's Genre). */
  menus?: SideMenu[]
  /** Switches under Sort (Media's Show unwatched only): A turns one on or off. */
  switches?: { id: string; name: string; on: boolean }[]
  onSwitch?: (id: string) => void
  /** An order picked from Sort's drop-down. */
  onSort?: (sort: string) => void
  /** Where A and right go from a list (a game tab: that list's own section); else the grid's cards. */
  targetOf?: (listId: string) => string
  /** The Customize button at the bottom of the lists (a game tab's sections and playlists). */
  onCustomize?: () => void
  /** Other buttons there, above Customize (Music's Add music), opening something over the tab. */
  actions?: { id: string; label: string; onClick: () => void }[]
  onSelect: (id: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const logoUrl = (logo && LOGOS[logo]) || LOGOS[tab]
  const current = lists.find((list) => list.id === selected)
  const [sorting, setSorting] = useState(false)
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  // The console stays while the bar slides out (and its space with it), then stops.
  const [spinning, setSpinning] = useState(open)
  useEffect(() => {
    if (open) return setSpinning(true)
    const timer = setTimeout(() => setSpinning(false), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [open])

  // Hidden (L2), the bar takes its drop-down with it.
  useEffect(() => {
    if (!open) {
      setSorting(false)
      setMenuOpen(null)
    }
  }, [open])

  // Keeps the focused list in view when there are more than fit (many playlists), with its
  // section's heading if it's the first under one; the first of all goes back to the very top.
  const reveal = (el: HTMLElement): void => {
    const list = box.current
    if (!list) return
    const heading = el.previousElementSibling?.classList.contains('side-bar-heading') ? (el.previousElementSibling as HTMLElement) : null
    const top = el === list.firstElementChild ? 0 : (heading ?? el).offsetTop
    if (top < list.scrollTop) list.scrollTop = top
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight
  }

  return (
    // One column for up and down: Sort and the lists (the grid beside it is another).
    <aside className="side-bar" aria-hidden={!open} data-nav-scope="">
      <LivingPanels panels={SIDE_BAR_PANELS} />
      {/* Its panel, drawn (moving, lit) by LivingPanels: after the drawing, so its grid (a layer
          LivingPanels adds to it and turns with it) lies on the drawing. */}
      <div className="side-bar-panel" />
      <h1 className="side-bar-title display">
        {/* The logo again, huge and faint behind it, fading down (as the empty cards' names; Henry 2026-12-06). */}
        <span className="side-bar-ghost" aria-hidden="true">
          {logoUrl ? <img src={logoUrl} alt="" /> : <span>{title}</span>}
        </span>
        {logoUrl ? <img className="side-bar-logo" src={logoUrl} alt={title} /> : <span className="side-bar-name">{title}</span>}
      </h1>
      {/* Hidden, the bar doesn't draw it. */}
      {spinning && <ConsoleSpin tab={tab} />}
      {sort !== undefined && (
        <div className="side-bar-sort">
          <button
            id="side-bar-sort"
            className={`side-bar-sort-button display${sorting ? ' open' : ''}`}
            tabIndex={-1}
            {...(open ? { 'data-focusable': '' } : {})}
            data-select-sound="move"
            data-nav-right={SIDE_GRID_CARDS}
            aria-haspopup="menu"
            aria-expanded={sorting}
            onClick={() => setSorting(true)}
          >
            Sort by: {sorts.find((s) => s.id === sort)?.name}
            <span className="side-bar-sort-arrow" aria-hidden="true" />
          </button>
          {sorting && (
            <SortMenu
              sort={sort}
              sorts={sorts}
              buttonId="side-bar-sort"
              onPick={(next) => {
                setSorting(false)
                if (next !== sort) onSort?.(next)
              }}
              onClose={() => setSorting(false)}
            />
          )}
        </div>
      )}
      {menus.map((m) => (
        <div className="side-bar-sort" key={m.id}>
          <button
            id={`side-bar-menu-${m.id}`}
            className={`side-bar-sort-button display${menuOpen === m.id ? ' open' : ''}${m.value !== m.options[0]?.id ? ' on' : ''}`}
            tabIndex={-1}
            {...(open ? { 'data-focusable': '' } : {})}
            data-select-sound="move"
            data-nav-right={SIDE_GRID_CARDS}
            aria-haspopup="menu"
            aria-expanded={menuOpen === m.id}
            onClick={() => setMenuOpen(m.id)}
          >
            <span className="side-bar-sort-label">
              {m.label}: {m.options.find((o) => o.id === m.value)?.name}
            </span>
            <span className="side-bar-sort-arrow" aria-hidden="true" />
          </button>
          {menuOpen === m.id && (
            <SortMenu
              sort={m.value}
              sorts={m.options}
              buttonId={`side-bar-menu-${m.id}`}
              onPick={(next) => {
                setMenuOpen(null)
                if (next !== m.value) m.onPick(next)
              }}
              onClose={() => setMenuOpen(null)}
            />
          )}
        </div>
      ))}
      {switches.map((s) => (
        <button
          key={s.id}
          className={`side-bar-switch${s.on ? ' on' : ''}`}
          role="switch"
          aria-checked={s.on}
          tabIndex={-1}
          {...(open ? { 'data-focusable': '' } : {})}
          data-select-sound="move"
          data-nav-right={SIDE_GRID_CARDS}
          onClick={() => onSwitch?.(s.id)}
        >
          <span className="side-bar-switch-name">{s.name}</span>
          <span className="toggle" aria-hidden="true">
            <span className="toggle-knob" />
          </span>
        </button>
      ))}
      <div className="side-bar-lists" ref={box} data-focus-memory="side-bar">
        {lists.map((list) => [
          list.section && (
            <h3 key={`${list.id}-section`} className="side-bar-heading display">
              {list.section}
            </h3>
          ),
          <button
            key={list.id}
            id={sideListId(list.id)}
            className={`side-bar-item display${list.id === selected ? ' active' : ''}`}
            tabIndex={-1}
            // Hidden, the bar can't take the cursor.
            {...(open ? { 'data-focusable': '' } : {})}
            {...(open && !current?.items.length && list.id === selected ? { 'data-focus-default': '' } : {})}
            data-select-sound="move"
            data-nav-right={targetOf?.(list.id) ?? SIDE_GRID_CARDS}
            onFocus={(event) => {
              reveal(event.currentTarget)
              onSelect(list.id)
            }}
            onClick={() => {
              const first = document.querySelector<HTMLElement>(targetOf?.(list.id) ?? SIDE_GRID_CARDS)
              if (first) focus(first)
            }}
          >
            {list.noCount ? list.name : `${list.name} (${(list.count ?? list.items.length).toLocaleString()})`}
          </button>
        ])}
      </div>
      {(onCustomize || actions.length > 0) && (
        <div className="side-bar-actions">
          {actions.map((a) => (
            <button
              key={a.id}
              className="side-bar-customize display"
              tabIndex={-1}
              {...(open ? { 'data-focusable': '' } : {})}
              data-select-sound="move"
              data-nav-right={SIDE_GRID_CARDS}
              onClick={a.onClick}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {a.label}
            </button>
          ))}
          {onCustomize && (
            <button
              className="side-bar-customize display"
              tabIndex={-1}
              {...(open ? { 'data-focusable': '' } : {})}
              data-select-sound="move"
              data-nav-right={SIDE_GRID_CARDS}
              onClick={onCustomize}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
              Customize
            </button>
          )}
        </div>
      )}
    </aside>
  )
}

/**
 * Sort's drop-down: the orders, opening on the one in use. Up and down and A inside it; B
 * closes it. Either way the cursor goes back to Sort.
 */
export function SortMenu({ sort, sorts, buttonId, onPick, onClose }: { sort: string; sorts: { id: string; name: string }[]; buttonId: string; onPick: (sort: string) => void; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null)
  const back = (): void => {
    const button = document.getElementById(buttonId)
    if (button) focus(button)
  }

  useEffect(() => {
    const now = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (now) focus(now)
  }, [])
  useTrapClose(() => {
    onClose()
    back()
  })

  return (
    <div className="side-bar-sort-menu" role="menu" ref={menu} data-focus-trap="">
      {sorts.map((s) => (
        <button
          key={s.id}
          className="side-bar-sort-option display"
          // A long one (Music's genres) scrolls with the cursor.
          onFocus={(event) => event.currentTarget.scrollIntoView({ block: 'nearest' })}
          role="menuitemradio"
          aria-checked={s.id === sort}
          tabIndex={-1}
          data-focusable=""
          data-select-sound="move"
          onClick={() => {
            onPick(s.id)
            back()
          }}
        >
          {s.name}
        </button>
      ))}
    </div>
  )
}

/** A list's button in the bar, for B from the grid to come back to. */
export function sideListId(id: string): string {
  return `side-list-${id.replace(/[^A-Za-z0-9_-]/g, '_')}`
}
