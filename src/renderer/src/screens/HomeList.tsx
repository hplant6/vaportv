import { useEffect, useRef, useState } from 'react'
import type { HomeData, RecentItem } from '../../../shared/types'
import { BoxStage, preloadCovers } from '../components/BoxStage'
import { NavBar, type Screen } from '../components/NavBar'
import { HomeShelf } from './Home'
import { toast } from '../components/Toast'
import { type Direction, FAVORITE_EVENT, focus, OWN_DIRECTION_EVENT } from '../input/focus'
import { play } from '../input/sounds'
import { useGameSelected } from './ListView'
import { HOME_CHANGED_EVENT } from './Settings'

/** Names shown in each column at once; the window follows the cursor. */
const ROWS = 5

/** Where each column's cursor was, kept while pistonTV runs (back on Home, where you left it). */
const place = { column: 0, rows: [0, 0] }

/**
 * Home in List (Settings → Theme → Layout; Henry 2026-12-11): two lists side by side under the line,
 * Recent and Favorites (games starred with Y, from every tab), and in the third column the highlighted
 * game's case in 3D, its poster art only, smaller than the other tabs' (between the line and the
 * foot). Above the line, the Shelf, as on Home in Sections. Up and down move in a column, left and right
 * between them; up from a column's first goes to the top bar. A plays, Y stars, as anywhere.
 */
export function HomeList({ data, onNavigate }: { data: HomeData; onNavigate: (screen: Screen) => void }) {
  const played = data.recents.length > 0
  const columns: { id: string; name: string; items: RecentItem[]; empty: string }[] = [
    { id: 'recent', name: played ? 'Recent' : 'Your games', items: played ? data.recents : data.yourGames, empty: 'No games yet.' },
    { id: 'favorites', name: 'Favorites', items: data.favoriteGames ?? [], empty: 'Press Y on a game to make it a favorite.' }
  ]
  const [column, setColumn] = useState(() => (columns[place.column].items.length ? place.column : columns.findIndex((c) => c.items.length) === -1 ? 0 : columns.findIndex((c) => c.items.length)))
  const [rows, setRows] = useState(() => place.rows.slice())
  const at = (c: number): number => Math.min(rows[c], Math.max(0, columns[c].items.length - 1))
  const item = columns[column].items[at(column)] ?? null
  const selected = useGameSelected(item)
  const [owning, setOwning] = useState(false)
  const title = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    place.column = column
    place.rows = rows.slice()
    const list = columns[column].items
    const i = at(column)
    preloadCovers([list[i + 1], list[i - 1]].map((g) => g && (g.box ?? g.cover)))
  }, [column, rows, data])

  // Y stars the highlighted game (or unstars it), as in its own tab; Home reloads, so Favorites shows
  // it at once. (Home had no handler for a game's Y: only Favorite Apps', in App.)
  useEffect(() => {
    const onFavorite = (event: Event): void => {
      const el = (event as CustomEvent<HTMLElement>).detail
      const id = el?.dataset.itemId
      if (!id || el.dataset.appId || !el.closest('.home-list')) return
      const name = el.getAttribute('aria-label') ?? 'Game'
      window.steamtv.toggleFavorite(id).then((on) => {
        play(on ? 'favorite' : 'move')
        toast(on ? `Added ${name} to Favorites` : `Removed ${name} from Favorites`)
        window.dispatchEvent(new Event(HOME_CHANGED_EVENT))
      })
    }
    window.addEventListener(FAVORITE_EVENT, onFavorite)
    return () => window.removeEventListener(FAVORITE_EVENT, onFavorite)
  }, [])

  useEffect(() => {
    if (!owning) return
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction === 'left' || direction === 'right') {
        const next = column + (direction === 'right' ? 1 : -1)
        if (next < 0 || next >= columns.length || !columns[next].items.length) return
        play('move')
        setColumn(next)
        return
      }
      const i = at(column)
      if (direction === 'up' && i === 0) {
        const tab = document.querySelector<HTMLElement>('.nav .nav-tab.active')
        if (tab) focus(tab)
        return
      }
      const next = Math.max(0, Math.min(columns[column].items.length - 1, i + (direction === 'down' ? 1 : -1)))
      if (next === i) return
      play('move')
      setRows((was) => was.map((r, c) => (c === column ? next : r)))
    }
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection)
    return () => window.removeEventListener(OWN_DIRECTION_EVENT, onDirection)
  }, [owning, column, rows, data])


  return (
    <div className="page list-layout">
      <NavBar active="home" onNavigate={onNavigate} />
      <div className="list-view home-list" {...(owning ? { 'data-own-directions': '' } : {})}>
        <div className="list-main">
          {/* The Shelf across the top, as on Home in Sections (Henry): the highlighted game's picture
              (Settings → Home: screenshot, video or poster), its facts and synopsis, its logo. */}
          <div className="home-list-shelf">
            <HomeShelf item={item} />
          </div>
          {/* Holds the cursor (and, for Y and A, which game): nothing of its own to see, the rows show where it is. */}
          <button
            ref={title}
            className="home-list-cursor"
            tabIndex={-1}
            data-focusable=""
            data-focus-default=""
            {...selected.attrs}
            aria-label={item?.title ?? 'Home'}
            onFocus={() => setOwning(true)}
            onBlur={() => setOwning(false)}
            onClick={(event) => item && selected.open(event.currentTarget)}
          />
          <div className="list-rule" aria-hidden="true" />
          <div className="home-columns">
            {columns.map((c, n) => {
              const i = at(n)
              const from = Math.max(0, Math.min(i - 1, c.items.length - ROWS))
              return (
                <section key={c.id} className={`home-column${n === column ? ' active' : ''}`}>
                  <h3 className="home-column-name display">
                    {c.name} <span className="home-column-count">{c.items.length}</span>
                  </h3>
                  {c.items.length ? (
                    <ol className="home-column-rows">
                      {c.items.slice(from, from + ROWS).map((g, k) => (
                        <li key={g.id} className={`home-row${from + k === i ? ' at' : ''}`}>
                          {g.title}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="home-column-empty">{c.empty}</p>
                  )}
                </section>
              )
            })}
          </div>
        </div>
        {/* The third column: the highlighted game's case, its poster art only (Henry). */}
        <div className="list-art">
          <BoxStage cover={item ? (item.box ?? item.cover) : undefined} title={item?.title} platform={selected.caseKind} media={null} soloBoard={false} hidden={!item} />
        </div>
      </div>
    </div>
  )
}
