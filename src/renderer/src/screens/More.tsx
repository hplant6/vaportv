import { useEffect, useState } from 'react'
import { useTabArrangement } from '../availableTabs'
import { useTabLayout } from '../theme'
import { ListView, type ListSelected } from './ListView'
import { remember, remembered } from './sideLayout'
import { ConsoleSpin, useSpinningConsoles } from '../background/ConsoleSpin'
import { PRODUCTS } from '../background/products'
import { NavBar, TABS, type Screen } from '../components/NavBar'
import { LOGOS } from '../components/SideBar'
import { usePageScroll } from './usePageScroll'

/** Each console's controller in outline (from Henry's ES-DE theme, cathode-es-de), by tab id: the tiles' line drawings. */
const CONTROLLERS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/controllers/*.svg', { query: '?url', import: 'default', eager: true })).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    url
  ])
)

/** The More tab you last opened: back on More, the cursor starts on it. */
let lastPicked: Screen | null = null

/** Remembers a tab opened from More (App sends B from it back here, onto it). */
export function pickedFromMore(screen: Screen): void {
  lastPicked = screen
}

/** The cursor must rest on a tile this long before its console loads (passing over them doesn't load each one). */
const SPIN_AFTER_MS = 350
/** One turn every this many seconds: brisker than the left bar's, as it's only while the tile's picked. */
const TURN_SECONDS = 8
/** How long the console takes to slide away (app.css: .more-tile-spin's transition) before it's let go. */
const SLIDE_OUT_MS = 400

/**
 * One of More's tiles: the tab's logo (or name, for those without one: Apps, Video, Music), large
 * in the middle. Picked, the logo shrinks up to the top and the console, turning, slides up from
 * the bottom once it's drawn; left, the console slides away and the logo comes back down.
 */
function MoreTile({ id, label, isDefault, onOpen }: { id: Screen; label: string; isDefault: boolean; onOpen: () => void }) {
  const logo = LOGOS[id]
  const controller = CONTROLLERS[id]
  const hasModel = !!PRODUCTS[id]
  const spinning = useSpinningConsoles()
  const [focused, setFocused] = useState(false)
  const picked = focused && hasModel && !!spinning
  // The turning view is there (it lingers while it slides away)…
  const [mounted, setMounted] = useState(false)
  // …and has drawn its first frame (so, picked, it slides in; picked again before it's gone, straight back).
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (picked) {
      const timer = setTimeout(() => setMounted(true), SPIN_AFTER_MS)
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(() => {
      setMounted(false)
      setReady(false)
    }, SLIDE_OUT_MS)
    return () => clearTimeout(timer)
  }, [picked])
  return (
    <button
      className={`app-tile more-tile${hasModel ? ' has-model' : ''}${picked ? ' picked' : ''}${picked && ready ? ' drawn' : ''}`}
      tabIndex={-1}
      data-focusable=""
      {...(isDefault ? { 'data-focus-default': '' } : {})}
      data-more-tab={id}
      aria-label={label}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={onOpen}
    >
      {/* The logo again, huge and faint across the top, fading out (Henry's layout, 2026-12-06). */}
      <span className="more-tile-ghost" aria-hidden="true">
        {logo ? <img src={logo} alt="" /> : <span className="display">{label}</span>}
      </span>
      {controller && <img className="more-tile-controller" src={controller} alt="" />}
      <span className="more-tile-head">{logo ? <img className="more-tile-logo" src={logo} alt="" /> : <span className="more-tile-name display">{label}</span>}</span>
      {hasModel && (
        <span className="more-tile-console">
          {mounted && <ConsoleSpin tab={id} className="more-tile-spin" turnSeconds={TURN_SECONDS} onReady={() => setReady(true)} />}
        </span>
      )}
    </button>
  )
}

/** Each tab's few words in list view: who made it, when, and what it is. */
const ABOUT: Record<string, [string, string, Kind]> = {
  steam: ['Valve', '2003', 'pc'],
  switch: ['Nintendo', '2017', 'hybrid'],
  ps3: ['Sony', '2006', 'home'],
  ps4: ['Sony', '2013', 'home'],
  xbox: ['Microsoft', '2001', 'home'],
  xbox360: ['Microsoft', '2005', 'home'],
  ps2: ['Sony', '2000', 'home'],
  psx: ['Sony', '1994', 'home'],
  psp: ['Sony', '2004', 'handheld'],
  psvita: ['Sony', '2011', 'handheld'],
  gamecube: ['Nintendo', '2001', 'home'],
  wii: ['Nintendo', '2006', 'home'],
  wiiu: ['Nintendo', '2012', 'home'],
  dreamcast: ['Sega', '1998', 'home'],
  saturn: ['Sega', '1994', 'home'],
  n64: ['Nintendo', '1996', 'home'],
  nes: ['Nintendo', '1983', 'home'],
  snes: ['Nintendo', '1990', 'home'],
  mastersystem: ['Sega', '1985', 'home'],
  genesis: ['Sega', '1988', 'home'],
  sega32x: ['Sega', '1994', 'home'],
  segacd: ['Sega', '1991', 'home'],
  tg16: ['NEC', '1987', 'home'],
  atari7800: ['Atari', '1986', 'home'],
  jaguar: ['Atari', '1993', 'home'],
  gb: ['Nintendo', '1989', 'handheld'],
  gbc: ['Nintendo', '1998', 'handheld'],
  gba: ['Nintendo', '2001', 'handheld'],
  nds: ['Nintendo', '2004', 'handheld'],
  n3ds: ['Nintendo', '2011', 'handheld'],
  gamegear: ['Sega', '1990', 'handheld'],
  lynx: ['Atari', '1989', 'handheld'],
  neogeo: ['SNK', '1990', 'home'],
  neogeocd: ['SNK', '1994', 'home'],
  pcfx: ['NEC', '1994', 'home'],
  arcade: ['Arcade', '', 'arcade']
}
type Kind = 'home' | 'hybrid' | 'handheld' | 'pc' | 'arcade'
const KIND_NAME: Record<Kind, string> = { home: 'Home console', hybrid: 'Home and handheld', handheld: 'Handheld', pc: 'PC games', arcade: 'Arcade machines' }
const OTHER_NAME: Record<string, string> = { apps: 'Apps', media: 'Films and TV', music: 'Music' }

/** A tab in list view: its name, and what list view shows of it (it opens the tab). */
type MoreEntry = { id: Screen; title: string; selected: ListSelected }
const NO_ENTRY: ListSelected = { facts: [], caseKind: 'console', media: null, soloBoard: false, attrs: {}, open: () => undefined }
function useEntrySelected(entry: MoreEntry | null): ListSelected {
  return entry?.selected ?? NO_ENTRY
}

/**
 * On the right of More's list view: the picked tab's console itself, facing forward and swaying (Henry), once the
 * cursor has rested on it (scrolling past doesn't load each), fading in when drawn; put away while
 * a panel's out. A tab without a model: its logo.
 */
function MoreStage({ tab, hidden }: { tab: Screen | null; hidden: boolean }) {
  const spinning = useSpinningConsoles()
  const [shown, setShown] = useState<Screen | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(false)
    const timer = setTimeout(() => setShown(tab), SPIN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [tab])
  if (!shown) return null
  const logo = LOGOS[shown]
  return (
    <div className={`more-stage${hidden ? ' hidden' : ''}${ready || !PRODUCTS[shown] || spinning === false ? ' ready' : ''}`}>
      {PRODUCTS[shown] && spinning !== false ? (
        <ConsoleSpin key={shown} tab={shown} className="more-stage-spin" motion="sway" onReady={() => setReady(true)} />
      ) : logo ? (
        <img className="more-stage-logo" src={logo} alt="" />
      ) : null}
    </div>
  )
}

const MORE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 5h16v2H4V5Zm0 6h16v2H4v-2Zm0 6h16v2H4v-2Z" />
  </svg>
)

const LISTS: { id: string; name: string; has: (id: Screen) => boolean }[] = [
  { id: 'all', name: 'Everything', has: () => true },
  { id: 'home', name: 'Home consoles', has: (id) => ['home', 'hybrid', 'pc', 'arcade'].includes(ABOUT[id]?.[2] ?? '') },
  { id: 'handheld', name: 'Handhelds', has: (id) => ['handheld', 'hybrid'].includes(ABOUT[id]?.[2] ?? '') },
  { id: 'other', name: 'Apps, video and music', has: (id) => !ABOUT[id] }
]

/**
 * The More tab: every tab that isn't in the bar, as a grid of tiles (any number of them;
 * Settings → Tabs chooses which go here). A opens one; B from there comes back here.
 */
export function More({ onNavigate }: { onNavigate: (screen: Screen) => void }) {
  const scroll = usePageScroll()
  const { more } = useTabArrangement()
  const tabs = more.map((id) => TABS.find((t) => t.id === id) ?? { id: id as Screen, label: id })
  const start = tabs.some((t) => t.id === lastPicked) ? lastPicked : tabs[0]?.id
  const open = (id: Screen): void => {
    pickedFromMore(id)
    onNavigate(id)
  }
  const layout = useTabLayout('more')
  const [list, setList] = useState(() => remembered().lists.more ?? 'all')

  if (layout === 'list') {
    const lists = LISTS.map((l) => ({ ...l, items: tabs.filter((t) => l.has(t.id)) })).filter((l) => l.id === 'all' || l.items.length > 0)
    const current = lists.find((l) => l.id === list) ?? lists[0]
    const entryOf = (t: { id: Screen; label: string }): MoreEntry => {
      const about = ABOUT[t.id]
      const facts = about ? [about[0] === 'Arcade' ? '' : about[0], about[1], KIND_NAME[about[2]]].filter(Boolean) : [OTHER_NAME[t.id] ?? 'pistonTV']
      return { id: t.id, title: t.label, selected: { facts, caseKind: 'console', media: null, soloBoard: false, attrs: { 'data-more-tab': t.id }, open: () => open(t.id) } }
    }
    return (
      <div className="page list-layout">
        <NavBar active="more" onNavigate={onNavigate} />
        <ListView
          placeKey={`more:${current.id}`}
          tab="more"
          viewTab="more"
          items={current.items.map(entryOf)}
          useSelected={useEntrySelected}
          countIcon={MORE_ICON}
          consoleName="More"
          empty="Every tab is in the bar (Settings → Tabs)."
          lists={lists.map((l) => ({ id: l.id, name: l.name, count: l.items.length }))}
          list={current.id}
          onList={(id) => {
            setList(id)
            remember((saved) => {
              saved.lists.more = id
            })
          }}
          menus={[]}
          noFavorites
          art={(item, hidden) => <MoreStage tab={item?.id ?? null} hidden={hidden} />}
        />
      </div>
    )
  }

  return (
    <div className="page">
      <NavBar active="more" onNavigate={onNavigate} />
      <div className="page-viewport">
        <div className="page-scroll" {...scroll}>
          <section className="favorites no-recents">
            <h2 className="section-label display">More ({tabs.length})</h2>
            <div className="favorites-grid" data-focus-memory="more">
              {tabs.map((t) => (
                <MoreTile key={t.id} id={t.id} label={t.label} isDefault={t.id === start} onOpen={() => open(t.id)} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
