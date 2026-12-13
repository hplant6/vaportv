import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import type { HideableTab } from '../../../shared/types'
import { BAR_ROOM, TAB_LIST } from '../../../shared/tabs'
import { focus, GRAB_CANCEL_EVENT, GRAB_MOVE_EVENT, type Direction } from '../input/focus'
import { refreshTabs } from '../availableTabs'
import { toast } from './Toast'
import { MoveIcon } from './icons'
import { setTabView, tabLayout, type TabLayout, tabView, THEME_CHANGED_EVENT } from '../theme'

type Place = 'bar' | 'more' | 'off'
type Places = Record<Place, HideableTab[]>

const PLACES: Place[] = ['bar', 'more', 'off']
/** How many each place holds (the bar's, besides Home and More). */
const ROOM: Record<Place, number> = { bar: BAR_ROOM, more: Infinity, off: Infinity }
const FULL: Record<Place, string> = { bar: `The bar holds ${BAR_ROOM} tabs besides Home and More`, more: '', off: '' }

const label = (id: HideableTab | 'home'): string => TAB_LIST.find((t) => t.id === id)?.label ?? id

/**
 * One step up or down for a picked-up tab: within its place, or over the edge into the next
 * place (the end of the one above, the start of the one below). Moving up into a full place
 * pushes that place's last tab down to take its spot (a full bar's last tab goes to More);
 * moving down into a full one can't. Null if it can't go, or a message if it's full.
 */
function step(places: Places, id: HideableTab, direction: 'up' | 'down'): Places | string | null {
  const from = PLACES.find((p) => places[p].includes(id))!
  const list = places[from]
  const i = list.indexOf(id)
  const j = direction === 'up' ? i - 1 : i + 1
  if (j >= 0 && j < list.length) {
    const next = list.filter((t) => t !== id)
    next.splice(j, 0, id)
    return { ...places, [from]: next }
  }
  const to = PLACES[PLACES.indexOf(from) + (direction === 'up' ? -1 : 1)]
  if (!to) return null
  if (places[to].length >= ROOM[to]) {
    if (direction === 'down') return FULL[to]
    const bumped = places[to][places[to].length - 1]
    return { ...places, [to]: [...places[to].slice(0, -1), id], [from]: [bumped, ...list.filter((t) => t !== id)] }
  }
  return {
    ...places,
    [from]: list.filter((t) => t !== id),
    [to]: direction === 'up' ? [...places[to], id] : [id, ...places[to]]
  }
}

/**
 * Settings → Tabs: where each tab goes (the top bar, More, or off) and in what order.
 * A picks a tab up, Up and Down move it (over into the next place at either end), A puts it
 * down and saves, B puts it back. Home always comes first in the bar.
 */
export function TabsSettings() {
  const [places, setPlaces] = useState<Places | null>(null)
  // The tab being moved, and where everything was when it was picked up (for B).
  const [grab, setGrab] = useState<{ id: HideableTab; before: Places } | null>(null)

  useEffect(() => {
    window.steamtv.tabs.get().then(({ bar, more, off }) => setPlaces({ bar, more, off }))
  }, [])

  // A tab moving into another place is a new row there: keep the cursor on it. Moving within
  // its place it keeps the cursor but not its spot, so the pane is told to follow it (it scrolls
  // to what takes focus): without that, a tab carried up a long list went off the screen.
  useLayoutEffect(() => {
    if (!grab) return
    const row = document.querySelector<HTMLElement>(`.tab-row[data-tab-id="${grab.id}"]`)
    if (!row) return
    if (document.activeElement !== row) focus(row)
    else row.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
  }, [grab, places])

  const save = useCallback((next: Places) => {
    window.steamtv.tabs.set({ bar: next.bar, more: next.more }, next.off).then(refreshTabs)
  }, [])

  useEffect(() => {
    if (!grab || !places) return
    const onMove = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail
      if (direction !== 'up' && direction !== 'down') return
      const next = step(places, grab.id, direction)
      if (typeof next === 'string') toast(next)
      else if (next) setPlaces(next)
    }
    const onCancel = (): void => {
      setPlaces(grab.before)
      setGrab(null)
    }
    window.addEventListener(GRAB_MOVE_EVENT, onMove)
    window.addEventListener(GRAB_CANCEL_EVENT, onCancel)
    return () => {
      window.removeEventListener(GRAB_MOVE_EVENT, onMove)
      window.removeEventListener(GRAB_CANCEL_EVENT, onCancel)
    }
  }, [grab, places])

  const press = (id: HideableTab): void => {
    if (!places) return
    if (grab?.id === id) {
      setGrab(null)
      save(places)
    } else setGrab({ id, before: places })
  }

  const row = (id: HideableTab) => {
    const moving = grab?.id === id
    return (
      <button
        key={id}
        className={`setting-row tab-row${moving ? ' grabbed' : ''}`}
        tabIndex={-1}
        aria-label={label(id)}
        aria-pressed={moving}
        data-tab-id={id}
        data-focusable=""
        data-select-sound="move"
        {...(moving ? { 'data-grabbed': '' } : {})}
        onClick={() => press(id)}
      >
        <MoveIcon className="tab-grip" />
        <span className="setting-name display">{label(id)}</span>
        <span className="setting-detail">{moving ? 'Up or down to move · A to put down · B to cancel' : 'A to move'}</span>
      </button>
    )
  }

  const group = (place: Place, heading: string, help: string, rows: HideableTab[], lead?: React.ReactNode) => (
    <div className="settings-group">
      <h3 className="settings-heading display">{heading}</h3>
      <p className="settings-help">{help}</p>
      <div className="setting-list" data-focus-memory={`settings-tabs-${place}`}>
        {lead}
        {rows.map(row)}
        {!lead && rows.length === 0 && <p className="settings-help tab-empty">Nothing here yet.</p>}
      </div>
    </div>
  )

  if (!places) return null
  return (
    <>
      {group(
        'bar',
        'Top bar',
        `Up to ${BAR_ROOM} tabs, with Home always first and More last. A picks a tab up; up and down move it, here or into More or Off. Moving one up into a full bar sends its last tab to More.`,
        places.bar,
        <div className="setting-row tab-row fixed">
          <MoveIcon className="tab-grip" />
          <span className="setting-name display">Home</span>
          <span className="setting-detail">Always first</span>
        </div>
      )}
      {group('more', 'More', 'Any number of tabs, as tiles on the More screen: the More tab at the end of the bar opens it.', places.more)}
      {group('off', 'Off', "Tabs you don't use. Consoles appear in this list once they have games.", places.off)}
      <TabViews tabs={['home', ...places.bar, 'more', ...places.more]} />
    </>
  )
}

const VIEW_NAME: Record<TabLayout, string> = { sections: 'Sections', list: 'List' }
/** A press steps on: the default, then Sections, then List, then the default again. */
const NEXT_VIEW = (view: TabLayout | null): TabLayout | null => (view === null ? 'sections' : view === 'sections' ? 'list' : null)

/**
 * Settings → Tabs → View (Henry 2026-12-13): each tab's layout, Sections or List, or the default (Settings → Theme →
 * Layout). A steps through them; it's kept at once. The tabs in the bar, then More and the tabs in it.
 */
function TabViews({ tabs }: { tabs: string[] }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const on = (): void => redraw((n) => n + 1)
    window.addEventListener(THEME_CHANGED_EVENT, on)
    return () => window.removeEventListener(THEME_CHANGED_EVENT, on)
  }, [])
  const fallback = VIEW_NAME[tabLayout()]
  return (
    <div className="settings-group">
      <h3 className="settings-heading display">View</h3>
      <p className="settings-help">{`Sections or List, tab by tab. Default follows Settings → Theme → Layout (now ${fallback}). A changes it; each tab's own Customize window and List's Filters can too.`}</p>
      <div className="setting-list" data-focus-memory="settings-tabs-view">
        {tabs.map((id) => {
          const view = tabView(id)
          const name = id === 'more' ? 'More' : label(id as HideableTab)
          return (
            <button
              key={id}
              className={`setting-row tab-view-row${view ? ' on' : ''}`}
              tabIndex={-1}
              aria-label={`${name}: ${view ? VIEW_NAME[view] : `Default, ${fallback}`}`}
              data-focusable=""
              data-select-sound="move"
              onClick={() => setTabView(id, NEXT_VIEW(view))}
            >
              <span className="setting-name display">{name}</span>
              <span className="setting-detail">{view ? VIEW_NAME[view] : `Default (${fallback})`}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
