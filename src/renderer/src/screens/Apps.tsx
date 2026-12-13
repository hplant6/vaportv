import { useEffect, useState } from 'react'
import { listOrder, resolveSections, type TabSection } from '../../../shared/tabSections'
import type { AppItem, HomeData } from '../../../shared/types'
import { AppTile, isBuiltinApp, openApp } from '../components/AppTile'
import { AppRow } from '../components/AppRow'
import { LibraryToolbar, type ToolbarMenu } from '../components/LibraryToolbar'
import { SideBar, sideListId, type SideList } from '../components/SideBar'
import { TabCustomize } from '../components/TabCustomize'
import { NavBar, type Screen } from '../components/NavBar'
import { useTabLayout } from '../theme'
import { ListView, type ListSelected } from './ListView'
import { remember, remembered, SideGrid, useSideBarOpen } from './sideLayout'

const SCREEN = 'apps'

/** What setting up an app takes, in a few words (list view's facts). */
const SETUP: Record<string, string> = {
  install: 'Set up: install it',
  web: 'Set up: a streaming site',
  emudeck: 'Set up: comes with EmuDeck',
  shortcut: 'Set up: add it to Steam'
}

/** An app in list view: its name and what list view shows of it. */
type AppEntry = { id: string; title: string; favorite?: boolean; selected: ListSelected }
const NO_ENTRY: ListSelected = { facts: [], caseKind: 'app', media: null, soloBoard: false, attrs: {}, open: () => undefined }
function useEntrySelected(entry: AppEntry | null): ListSelected {
  return entry?.selected ?? NO_ENTRY
}

/** An app as a list view entry: ready or what it needs, a tool of pistonTV's, on Home; its tile on a thin case; A opens it as its tile does. */
function entryOf(app: AppItem): AppEntry {
  const ready = !app.state || app.state.ready
  const facts = [
    isBuiltinApp(app.id) ? 'Part of pistonTV' : undefined,
    ready ? 'Ready' : (SETUP[app.state?.setup ?? ''] ?? 'Needs setting up'),
    app.state?.program && !ready ? app.state.program : undefined,
    app.favorite ? 'On Home' : undefined
  ].filter((f): f is string => !!f)
  return {
    id: app.id,
    title: app.name,
    favorite: app.favorite,
    selected: { facts, cover: app.tile || undefined, caseKind: 'app', media: null, soloBoard: false, attrs: { 'data-app-id': app.id }, open: (from) => openApp(app, from) }
  }
}

/** The count's icon in list view: a grid of apps. */
const APPS_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" />
  </svg>
)

const SORTS = [
  { id: 'order', name: 'The tab’s order' },
  { id: 'name', name: 'Name' }
]

/** The Apps tab: every app tile, laid out like Home's Favorite Apps. Y adds one to Home or takes it off. In List (Settings → Theme → Layout), a list view as the other tabs. */
const sectionId = (listId: string): string => `section-apps-${listId}`

export function Apps({ apps, onNavigate }: { apps: HomeData['apps']; onNavigate: (screen: Screen) => void }) {
  const layout = useTabLayout('apps')
  // In List the lists are in its own panel: the bar's state is left alone.
  const open = useSideBarOpen(SCREEN, layout !== 'list')
  const [list, setList] = useState(() => remembered().lists[SCREEN] ?? 'all')
  const [sort, setSort] = useState(() => remembered().sorts[SCREEN] ?? 'order')
  /** The tab's sections as saved in Customize (undefined: never changed). */
  const [savedSections, setSavedSections] = useState<TabSection[] | undefined>(undefined)
  const [customizing, setCustomizing] = useState(false)
  /** The bar's cursor on a list: the page scrolls to its section. */
  const [jump, setJump] = useState<{ id: string; n: number } | undefined>(undefined)
  useEffect(() => {
    window.steamtv.tabSections.get(SCREEN).then(setSavedSections)
  }, [])

  const sorted = (items: AppItem[]): AppItem[] => (sort === 'name' ? [...items].sort((a, b) => a.name.localeCompare(b.name)) : items)
  const lists: SideList<AppItem>[] = [
    { id: 'all', name: 'All apps', items: sorted(apps), empty: 'No apps yet.' },
    { id: 'favorites', name: 'On Home', items: sorted(apps.filter((a) => a.favorite)), empty: 'Press Y on an app to put it on Home.' }
  ]
  // The left bar and its sections, as the other tabs have (Henry 2026-12-13): by default On Home in a row, All apps a grid below.
  const sections = resolveSections(
    lists.map((l) => l.id),
    savedSections,
    'rows',
    new Set(),
    'wide'
  )
  const shownSections = sections.filter((s) => !s.hidden)
  const barLists = listOrder(shownSections).map((s) => lists.find((l) => l.id === s.id)!)
  const select = (id: string): void => {
    if (id === list) return
    setList(id)
    remember((saved) => {
      saved.lists[SCREEN] = id
    })
  }
  const menus: ToolbarMenu[] = [
    {
      id: 'sort',
      label: 'Sort by',
      value: sort,
      options: SORTS,
      onPick: (next) => {
        setSort(next)
        remember((saved) => {
          saved.sorts[SCREEN] = next
        })
      }
    }
  ]
  const customize = customizing && (
    <TabCustomize
      tab={SCREEN}
      label="Apps"
      lists={lists}
      sections={sections}
      onSections={(next) => {
        setSavedSections(next)
        void window.steamtv.tabSections.set(SCREEN, next)
      }}
      onPlaylistsChanged={() => undefined}
      onClose={() => setCustomizing(false)}
    />
  )

  if (layout === 'list') {
    const current = lists.find((l) => l.id === list) ?? lists[0]
    return (
      <div className="page list-layout">
        <NavBar active="apps" onNavigate={onNavigate} />
        <ListView
          placeKey={`${SCREEN}:${current.id}:${sort}`}
          tab={SCREEN}
          viewTab={SCREEN}
          items={current.items.map(entryOf)}
          useSelected={useEntrySelected}
          coverOf={(entry) => entry.selected.cover}
          countIcon={APPS_ICON}
          consoleName="Apps"
          empty={current.empty}
          lists={lists.map((l) => ({ id: l.id, name: l.name, count: l.items.length }))}
          list={current.id}
          onList={(id) => {
            setList(id)
            remember((saved) => {
              saved.lists[SCREEN] = id
            })
          }}
          menus={menus}
        />
      </div>
    )
  }

  const current = barLists.find((l) => l.id === list) ?? barLists[0]
  return (
    <div className={`page side-layout stacked${open ? '' : ' closed'}`}>
      <NavBar active="apps" onNavigate={onNavigate} />
      <SideBar
        tab={SCREEN}
        title="Apps"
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
        <SideGrid backTo={open && current ? `#${sideListId(current.id)}` : undefined} jump={jump}>
          <LibraryToolbar menus={menus} />
          {shownSections.map((section, index) => {
            const shown = lists.find((l) => l.id === section.id)!
            const title = `${shown.name} (${shown.items.length})`
            const isDefault = index === 0
            return (
              <section key={shown.id} id={sectionId(shown.id)} className={`stack-section apps-section ${section.style}${shown.items.length ? '' : ' empty'}`} onFocusCapture={() => select(shown.id)}>
                <h2 className="section-label display">{title}</h2>
                {!shown.items.length ? (
                  <p className="empty-note">{shown.empty}</p>
                ) : section.style === 'carousel' ? (
                  <AppRow apps={shown.items} hasDefault={isDefault} />
                ) : (
                  <div className="favorites-grid" data-focus-memory={`apps:${shown.id}`}>
                    {shown.items.map((app, i) => (
                      <AppTile key={app.id} app={app} isDefault={isDefault && i === 0} showFavorite />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </SideGrid>
      </div>
      {customize}
    </div>
  )
}
