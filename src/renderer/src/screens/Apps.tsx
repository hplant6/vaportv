import { useState } from 'react'
import type { AppItem, HomeData } from '../../../shared/types'
import { AppTile, isBuiltinApp, openApp } from '../components/AppTile'
import type { ToolbarMenu } from '../components/LibraryToolbar'
import { NavBar, type Screen } from '../components/NavBar'
import { useTabLayout } from '../theme'
import { ListView, type ListSelected } from './ListView'
import { remember, remembered } from './sideLayout'
import { usePageScroll } from './usePageScroll'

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
export function Apps({ apps, onNavigate }: { apps: HomeData['apps']; onNavigate: (screen: Screen) => void }) {
  const scroll = usePageScroll()
  const layout = useTabLayout('apps')
  const [list, setList] = useState(() => remembered().lists[SCREEN] ?? 'all')
  const [sort, setSort] = useState(() => remembered().sorts[SCREEN] ?? 'order')

  if (layout === 'list') {
    const sorted = (items: AppItem[]): AppItem[] => (sort === 'name' ? [...items].sort((a, b) => a.name.localeCompare(b.name)) : items)
    const lists = [
      { id: 'all', name: 'All apps', items: sorted(apps) },
      { id: 'favorites', name: 'On Home', items: sorted(apps.filter((a) => a.favorite)) }
    ]
    const current = lists.find((l) => l.id === list) ?? lists[0]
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
          empty={current.id === 'favorites' ? 'Press Y on an app to put it on Home.' : 'No apps yet.'}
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

  return (
    <div className="page">
      <NavBar active="apps" onNavigate={onNavigate} />
      <div className="page-viewport">
        <div className="page-scroll" {...scroll}>
          <section className="favorites no-recents">
            <h2 className="section-label display">Apps ({apps.length})</h2>
            <div className="favorites-grid" data-focus-memory="apps">
              {apps.map((app, index) => (
                <AppTile key={app.id} app={app} isDefault={index === 0} showFavorite />
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
