import { useEffect, useState } from 'react'
import { LIBRARY_SORTS, sortItems, type LibrarySort } from '../../../shared/librarySort'
import { listOrder, resolveSections, type TabSection } from '../../../shared/tabSections'
import { hasSideBar, TAB_LIST } from '../../../shared/tabs'
import type { CollectionRow, LibraryTab, PlaylistRow, RecentItem } from '../../../shared/types'
import { CardRow } from '../components/CardRow'
import { CollectionGrid, PosterGrid } from '../components/CollectionGrid'
import { NavBar, type Screen } from '../components/NavBar'
import { LOGOS, SideBar, sideListId, type SideList } from '../components/SideBar'
import { ListView, useGameSelected } from './ListView'
import { useTabLayout } from '../theme'
import { LibraryToolbar, type ToolbarMenu } from '../components/LibraryToolbar'
import { TabCustomize } from '../components/TabCustomize'
import { toast } from '../components/Toast'
import { FAVORITE_EVENT, focusContentDefault } from '../input/focus'
import { play } from '../input/sounds'
import { HOME_CHANGED_EVENT } from './Settings'
import { remember, remembered, SideGrid, useSideBarOpen } from './sideLayout'
import { usePageScroll } from './usePageScroll'

interface Props {
  /** Which tab this is, for the nav bar. */
  screen: Screen
  load: () => Promise<LibraryTab>
  /** Shown when there's nothing to list. */
  empty: string
  /** Toggles a game's favourite status (tabs that support favourites). */
  onFavorite?: (id: string) => Promise<boolean>
  logos: Record<string, string>
  onNavigate: (screen: Screen) => void
}

/** e.g. "Favorites (57)": the games shown in the row. */
function titleWithCount(row: CollectionRow): string {
  return `${row.name} (${row.items.length})`
}

/** The toolbar's Genre when it shows every game. */
const ALL_GENRES = 'all'

/** A section's element id, for the bar to jump to. */
function sectionId(listId: string): string {
  return `section-${listId.replace(/[^A-Za-z0-9_-]/g, '_')}`
}

function notInstalledNote(count: number): string | null {
  return count ? `${count} more not installed` : null
}

/**
 * A library tab (Steam, Switch): a section per collection, laid out as rows or a
 * grid per the Settings choice. A console's tab has a left bar instead (SideBar): its lists,
 * and the one the cursor is on as a single grid. Reloads as background art downloads arrive.
 */
export function Library({ screen, load, empty, onFavorite, logos, onNavigate }: Props) {
  const scroll = usePageScroll()
  const [tab, setTab] = useState<LibraryTab | null>(null)
  const bar = hasSideBar(screen)
  const layout = useTabLayout(screen)
  const [playlists, setPlaylists] = useState<PlaylistRow[]>([])
  // In List the left bar's button opens the Filters instead (ListView), so the bar's state is left alone.
  const open = useSideBarOpen(screen, bar && layout !== 'list')
  const [selected, setSelected] = useState(() => remembered().lists[screen] ?? 'all')
  const [sort, setSort] = useState<LibrarySort>(() => (remembered().sorts[screen] as LibrarySort | undefined) ?? 'title')
  /** The card the cursor's on (or was last on) in a Spotlight section, and which section. */
  const [genre, setGenre] = useState(() => remembered().genres[screen] ?? ALL_GENRES)
  /** The tab's sections as saved (undefined: never changed, so from its old layout). */
  const [savedSections, setSavedSections] = useState<TabSection[] | undefined>(undefined)
  const [customizing, setCustomizing] = useState(false)
  /** The bar's cursor on a list: the page scrolls to its section. */
  const [jump, setJump] = useState<{ id: string; n: number } | undefined>(undefined)

  useEffect(() => {
    if (bar) window.steamtv.tabSections.get(screen).then(setSavedSections)
  }, [bar, screen])

  // Loaded on opening, again when art arrives, and on coming back from a game (so what
  // was just played shows under Recently played straight away, as on Home). The bar's
  // playlists also when one changes (X on a game, Settings).
  useEffect(() => {
    const reload = (): void => {
      load().then(setTab)
      if (bar) window.steamtv.gamePlaylists.forTab(screen).then(setPlaylists)
    }
    reload()
    window.addEventListener('focus', reload)
    window.addEventListener(HOME_CHANGED_EVENT, reload)
    const offArt = window.steamtv.onArtUpdated(reload)
    return () => {
      window.removeEventListener('focus', reload)
      window.removeEventListener(HOME_CHANGED_EVENT, reload)
      offArt()
    }
  }, [load, bar, screen])

  useEffect(() => {
    if (!onFavorite) return
    const handler = (event: Event): void => {
      const el = (event as CustomEvent<HTMLElement>).detail
      const id = el.dataset.itemId
      const title = el.getAttribute('aria-label') ?? el.querySelector('.recent-title')?.textContent ?? 'Game'
      if (!id) return
      onFavorite(id).then((on) => {
        play(on ? 'favorite' : 'move')
        toast(on ? `Added ${title} to Favorites` : `Removed ${title} from Favorites`)
        load().then(setTab)
      })
    }
    window.addEventListener(FAVORITE_EVENT, handler)
    return () => window.removeEventListener(FAVORITE_EVENT, handler)
  }, [onFavorite, load])

  // On first load only; art reloads keep focus where it is.
  const loaded = tab !== null
  useEffect(() => {
    if (loaded) focusContentDefault()
  }, [loaded])

  const rows = tab?.rows

  if (bar && rows?.length) {
    const rowItems = (id: string) => rows.find((row) => row.id === id)?.items ?? []
    // The toolbar's Genre: only that genre's games, in every list.
    const inGenre = (items: RecentItem[]): RecentItem[] => (genre === ALL_GENRES ? items : items.filter((item) => item.genre === genre))
    // Every list in the sort chosen, but Recents: that's in the order played, by definition.
    const sorted = (items: RecentItem[]) => sortItems(inGenre(items), sort)
    const lists: SideList[] = [
      { id: 'all', name: 'All games', items: sorted(rowItems('all')), empty: 'No games here.' },
      { id: 'recent', name: 'Recents', items: inGenre(rowItems('recent')), empty: 'Games you play show up here.' },
      { id: 'favorites', name: 'Favorites', items: sorted(rowItems('favorites')), empty: 'Press Y on a game to make it a favorite.' },
      ...playlists.map((p) => ({
        id: `playlist:${p.id}`,
        name: p.name,
        items: sorted(p.items),
        empty: 'Press X on a game to put it in this playlist.'
      })),
      // Any other rows the tab has: Steam's collections and its non-Steam games; Arcade's systems.
      // Customize shows or hides each.
      ...rows
        .filter((row) => !['all', 'recent', 'favorites'].includes(row.id))
        .map((row) => ({ id: `row:${row.id}`, name: row.name, items: sorted(row.items), empty: 'No games here.' }))
    ]
    const sections = resolveSections(
      lists.map((list) => list.id),
      savedSections,
      tab?.layout ?? 'rows',
      new Set(rows.filter((row) => row.startsHidden).map((row) => `row:${row.id}`)),
      // A game tab starts with All games as a wide grid (Henry 2026-12-09), Recents and Favorites as carousels above it.
      'wide'
    )
    // Only lists with something in them (Henry 2026-12-05: no "Recents (0)" with a hint under it),
    // in the grid and the bar alike; all of them if every one's empty, so the tab isn't blank.
    const turnedOn = sections.filter((section) => !section.hidden)
    const withItems = turnedOn.filter((section) => lists.find((list) => list.id === section.id)!.items.length)
    const shownSections = withItems.length ? withItems : turnedOn
    // The bar lists the sections shown, each group together: the library (what the tab brings in
    // under a heading of its own: From Steam, Systems), then the playlists made here, under Playlists.
    const barLists: SideList[] = listOrder(shownSections).map((section) => lists.find((list) => list.id === section.id)!)
    const brought = screen === 'steam' ? 'From Steam' : screen === 'arcade' ? 'Systems' : null
    const firstBrought = barLists.findIndex((list) => list.id.startsWith('row:'))
    if (brought && firstBrought >= 0) barLists[firstBrought] = { ...barLists[firstBrought], section: brought }
    const firstPlaylist = barLists.findIndex((list) => list.id.startsWith('playlist:'))
    if (firstPlaylist >= 0) barLists[firstPlaylist] = { ...barLists[firstPlaylist], section: 'Playlists' }
    const current = barLists.find((list) => list.id === selected) ?? barLists[0]
    const label = TAB_LIST.find((t) => t.id === screen)?.label ?? screen
    const select = (id: string): void => {
      if (id === selected) return
      setSelected(id)
      remember((saved) => {
        saved.lists[screen] = id
      })
    }
    const genres = [...new Set(rowItems('all').map((item) => item.genre).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b))
    const menus: ToolbarMenu[] = [
      {
        id: 'sort',
        label: 'Sort by',
        value: sort,
        options: LIBRARY_SORTS,
        onPick: (next) => {
          setSort(next as LibrarySort)
          remember((saved) => {
            saved.sorts[screen] = next
          })
        }
      },
      ...(genres.length
        ? [
            {
              id: 'genre',
              label: 'Genre',
              value: genres.includes(genre) ? genre : ALL_GENRES,
              options: [{ id: ALL_GENRES, name: 'All' }, ...genres.map((g) => ({ id: g, name: g }))],
              onPick: (next: string) => {
                setGenre(next)
                remember((saved) => {
                  saved.genres[screen] = next
                })
              }
            }
          ]
        : [])
    ]
    // List view (Settings → Theme → Game tabs): the selected list as one list, no bar or sections.
    if (layout === 'list')
      return (
        <div className="page list-layout">
          <NavBar active={screen} onNavigate={onNavigate} />
          <ListView
            placeKey={`${screen}:${current?.id ?? 'all'}`}
            tab={screen}
            viewTab={screen}
            gameCovers
            useSelected={useGameSelected}
            coverOf={(game) => game.box ?? game.cover}
            items={current?.items ?? []}
            logo={LOGOS[screen === 'arcade' && current?.id.startsWith('row:') ? `arcade-${current.id.slice('row:'.length)}` : screen] ?? LOGOS[screen]}
            consoleName={label}
            empty={current?.empty ?? 'No games here.'}
            lists={barLists.map((l) => ({ id: l.id, name: l.name, count: l.items.length, section: l.section }))}
            list={current?.id ?? 'all'}
            onList={select}
            menus={menus}
          />
        </div>
      )
    return (
      <div className={`page side-layout stacked${open ? '' : ' closed'}`}>
        <NavBar active={screen} onNavigate={onNavigate} />
        <SideBar
          tab={screen}
          // Arcade's logo follows its systems: CPS2's on CPS2's list.
          logo={screen === 'arcade' && current?.id.startsWith('row:') ? `arcade-${current.id.slice('row:'.length)}` : undefined}
          title={label}
          lists={barLists}
          selected={current?.id ?? ''}
          open={open}
          onSelect={(id) => {
            select(id)
            setJump((was) => ({ id: sectionId(id), n: (was?.n ?? 0) + 1 }))
          }}
          targetOf={(id) => `#${sectionId(id)} [data-focusable]`}
          onCustomize={() => setCustomizing(true)}
        />
        <div className="page-viewport">
          {/* B goes back to the section's list in the bar, or (bar hidden) Home as on any tab. */}
          <SideGrid backTo={open && current ? `#${sideListId(current.id)}` : undefined} jump={jump}>
            <LibraryToolbar menus={menus} />
            {shownSections.map((section, index) => {
              const list = lists.find((l) => l.id === section.id)!
              const title = `${list.name} (${list.items.length})`
              const memoryKey = `side-grid:${screen}:${list.id}`
              const isDefault = index === 0
              // The cursor in this section: the bar follows it.
              const follow = (): void => select(list.id)
              if (!list.items.length)
                return (
                  <section key={list.id} id={sectionId(list.id)} className="stack-section empty">
                    <h2 className="section-label display">{title}</h2>
                    <p className="empty-note">{genre !== ALL_GENRES ? 'None in this genre.' : list.empty}</p>
                  </section>
                )
              return (
                <div key={list.id} className={`stack-section ${section.style}`} onFocusCapture={follow}>
                  <div id={sectionId(list.id)}>
                    {section.style === 'carousel' ? (
                      <CardRow title={title} items={list.items} logos={logos} memoryKey={memoryKey} hasDefault={isDefault} />
                    ) : section.style === 'wide' ? (
                      <CollectionGrid title={title} items={list.items} logos={logos} memoryKey={memoryKey} hasDefault={isDefault} />
                    ) : (
                      <PosterGrid title={title} items={list.items} logos={logos} memoryKey={memoryKey} hasDefault={isDefault} />
                    )}
                  </div>

                </div>
              )
            })}
          </SideGrid>
        </div>
        {customizing && (
          <TabCustomize
            tab={screen}
            label={label}
            lists={lists}
            sections={sections}
            onSections={(next) => {
              setSavedSections(next)
              void window.steamtv.tabSections.set(screen, next)
            }}
            onPlaylistsChanged={() => window.steamtv.gamePlaylists.forTab(screen).then(setPlaylists)}
            onClose={() => setCustomizing(false)}
          />
        )}
      </div>
    )
  }

  const firstFilled = rows?.find((row) => row.items.length)?.id

  return (
    <div className="page">
      <NavBar active={screen} onNavigate={onNavigate} />
      <div className="page-viewport">
        <div className="page-scroll" {...scroll}>
          <div className={`collection-rows ${tab?.layout ?? 'rows'}`}>
            {rows?.length === 0 && <p className="empty-note">{empty}</p>}
            {rows?.map((row) => (
              <div key={row.id}>
                {row.items.length && (row.id === 'recent' ? tab?.recentsLayout : tab?.layout) === 'grid' ? (
                  <CollectionGrid
                    title={titleWithCount(row)}
                    items={row.items}
                    logos={logos}
                    memoryKey={`collection:${row.id}`}
                    hasDefault={row.id === firstFilled}
                    note={notInstalledNote(row.notInstalled) ?? row.hint}
                  />
                ) : row.items.length ? (
                  <CardRow
                    title={titleWithCount(row)}
                    items={row.items}
                    logos={logos}
                    memoryKey={`collection:${row.id}`}
                    hasDefault={row.id === firstFilled}
                    note={notInstalledNote(row.notInstalled) ?? row.hint}
                  />
                ) : (
                  <>
                    <h2 className="section-label display">{titleWithCount(row)}</h2>
                    <p className="empty-note">No games here.</p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
