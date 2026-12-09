import { useState } from 'react'
import type { HomeData, RecentItem } from '../../../shared/types'
import { isGrid } from '../../../shared/tabSections'
import { AppRow } from '../components/AppRow'
import { AppTile } from '../components/AppTile'
import { CardRow } from '../components/CardRow'
import { CollectionGrid, PosterGrid } from '../components/CollectionGrid'
import { ShelfCaption, SpotlightBackdrop, SpotlightSection } from '../components/Spotlight'
import { TAB_LIST } from '../../../shared/tabs'
import { ContinueWatching } from '../components/ContinueWatching'
import { MusicRow } from '../components/MusicRow'
import { NavBar, type Screen } from '../components/NavBar'
import { useHomeTop } from '../theme'
import { usePageScroll } from './usePageScroll'

export function Home({ data, onNavigate }: { data: HomeData; onNavigate: (screen: Screen) => void }) {
  const scroll = usePageScroll()

  // Home's top row: Recents, or Your games until anything's been played.
  const topRow = data.recents.length > 0 || data.yourGames.length > 0
  const top = useHomeTop()
  // The top row's game the cursor's on (or was last on), for a Shelf's or Hero's picture.
  const [picked, setPicked] = useState<RecentItem | null>(null)
  const played = data.recents.length > 0
  const topItems = played ? data.recents : data.yourGames
  const topTitle = played ? 'Recents' : 'Your games'
  const topKey = played ? 'recents' : 'your-games'
  return (
    <div className="page">
      <NavBar active="home" onNavigate={onNavigate} />
      <div className="page-viewport">
        <div className="page-scroll" {...scroll}>
          {data.recentsLayout === 'grid' && data.recents.length > 0 ? (
            // Grid: Recents grows downward, so Favorite Apps follows it down the page.
            <div className="home-flow">
              <CollectionGrid title="Recents" items={data.recents} logos={data.platformLogos} memoryKey="recents" hasDefault />
              <FavoriteApps data={data} variant="flow" />
              <ContinueWatching />
              <MusicRow />
              <Playlists data={data} />
            </div>
          ) : top !== 'rows' && topRow ? (
            // Slate's Shelf or Hero (Settings → Theme → Top of Home): the page flows down from a picture
            // of the top row's game, rather than sitting where the design has Recents.
            <div className={`home-flow home-${top}`}>
              {top === 'shelf' ? (
                <>
                  <HomeShelf item={picked && topItems.some((i) => i.id === picked.id) ? picked : (topItems[0] ?? null)} />
                  <CardRow className="home-top-row" title={topTitle} items={topItems} logos={data.platformLogos} memoryKey={topKey} hasDefault onItemFocus={setPicked} />
                </>
              ) : (
                <SpotlightSection
                  id="home-hero"
                  title={topTitle}
                  items={topItems}
                  logos={data.platformLogos}
                  memoryKey={topKey}
                  hasDefault
                  first
                  onFocusItem={setPicked}
                  focused={picked}
                />
              )}
              <FavoriteApps data={data} variant="flow" />
              <ContinueWatching />
              <MusicRow />
              <Playlists data={data} />
            </div>
          ) : (
            <>
              {data.recents.length > 0 ? (
                <CardRow
                  className="recents"
                  title="Recents"
                  items={data.recents}
                  logos={data.platformLogos}
                  memoryKey="recents"
                  hasDefault
                />
              ) : (
                // Nothing played yet (a fresh box): the games there are, in Recents' place.
                topRow && (
                  <CardRow
                    className="recents"
                    title="Your games"
                    items={data.yourGames}
                    logos={data.platformLogos}
                    memoryKey="your-games"
                    hasDefault
                  />
                )
              )}
              {/* Favorite Apps keeps its place in the Figma frame; playlist rows follow it down the page. */}
              <div className={`home-lower${topRow ? '' : ' no-recents'}`}>
                <FavoriteApps data={data} variant={topRow ? undefined : 'no-recents'} />
                <ContinueWatching />
                <MusicRow />
                <Playlists data={data} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Slate's Shelf: the top row's game (the one the cursor's on, or was last on) as a picture across the
 * top of the screen, behind the bar, fading out into the page above the row; its name and a line of
 * facts over the picture's lower left.
 */
function HomeShelf({ item }: { item: RecentItem | null }) {
  const consoleName = item ? TAB_LIST.find((tab) => tab.id === item.platform)?.label : undefined
  return (
    <>
      <div className="home-shelf-picture" aria-hidden="true">
        <SpotlightBackdrop item={item} />
      </div>
      <ShelfCaption item={item} consoleName={consoleName} />
    </>
  )
}

function FavoriteApps({ data, variant }: { data: HomeData; variant?: 'no-recents' | 'flow' }) {
  return (
    <section className={`favorites${variant ? ` ${variant}` : ''}`}>
      <h2 className="section-label display">Favorite Apps</h2>
      {data.apps.length === 0 ? (
        <p className="empty-note">Press Y on an app in the Apps tab to add it here.</p>
      ) : data.favoritesLayout === 'grid' ? (
        <div className="favorites-grid">
          {data.apps.map((app, index) => (
            <AppTile key={app.id} app={app} isDefault={variant === 'no-recents' && index === 0} />
          ))}
        </div>
      ) : (
        <AppRow apps={data.apps} hasDefault={variant === 'no-recents'} />
      )}
    </section>
  )
}

/**
 * Your playlists switched on for Home, in the order set in Settings → Home, each in its style
 * there (as a tab's sections: Spotlight, Carousel, or a grid, which goes last).
 */
function Playlists({ data }: { data: HomeData }) {
  // What the cursor's on (or was last on) in a Spotlight, and which playlist.
  const [spot, setSpot] = useState<{ playlist: string; item: RecentItem } | null>(null)
  const ordered = [...data.playlists.filter((p) => !isGrid(p.homeStyle)), ...data.playlists.filter((p) => isGrid(p.homeStyle))]
  return ordered.map((playlist) => {
    const shared = { title: playlist.name, items: playlist.items, logos: data.platformLogos, memoryKey: `playlist-${playlist.id}`, hasDefault: false }
    return (
      <div key={playlist.id} className={`home-playlist ${playlist.homeStyle}`}>
        {playlist.homeStyle === 'spotlight' ? (
          <SpotlightSection
            id={`home-playlist-${playlist.id}`}
            {...shared}
            first={false}
            onFocusItem={(item) => setSpot({ playlist: playlist.id, item })}
            focused={spot?.playlist === playlist.id ? spot.item : null}
          />
        ) : playlist.homeStyle === 'wide' ? (
          <CollectionGrid {...shared} />
        ) : playlist.homeStyle === 'posters' ? (
          <PosterGrid {...shared} />
        ) : (
          <CardRow className="playlist-row" {...shared} />
        )}
      </div>
    )
  })
}
