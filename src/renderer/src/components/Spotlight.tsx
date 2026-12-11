import { useEffect, useState } from 'react'
import type { RecentItem, SpotlightDetails } from '../../../shared/types'
import { backdropOf, shelfFactsOf, shelfPlayOf, synopsisOf } from './spotlightParts'

// The Shelf's picture and caption (Home's top, where ES-DE has scraped): the game the cursor's on,
// its picture (a hero banner where there is one, else its own art, softened) fading out at its
// edges, and its logo or name with a line of facts. The details (a Steam game's hero and logo, a
// console game's ES-DE logo and screenshot) are asked for once the cursor settles, and kept. The
// Spotlight sections these were made for were removed (Henry, 2026-12-11).

/** The cursor has to rest this long before the details are asked for (not on every card passed). */
const SETTLE_MS = 150

const known = new Map<string, Promise<SpotlightDetails>>()

function details(id: string): Promise<SpotlightDetails> {
  let found = known.get(id)
  if (!found) {
    found = window.steamtv.spotlight(id).catch(() => ({}))
    known.set(id, found)
  }
  return found
}

/** The item's details, once the cursor's settled on it ({} until then, and for ones without). */
function useDetails(item: RecentItem | null): SpotlightDetails {
  const [shown, setShown] = useState<{ id: string; details: SpotlightDetails } | null>(null)
  useEffect(() => {
    if (!item) return
    let live = true
    const timer = setTimeout(() => details(item.id).then((d) => live && setShown({ id: item.id, details: d })), SETTLE_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [item])
  return shown && item && shown.id === item.id ? shown.details : {}
}

interface Layer {
  url: string
  soft: boolean
  snap: boolean
  key: number
}

let layerKey = 0

/** The banner's picture for a game: its hero, else a screenshot of it in play, else its own art softened. */
export function SpotlightBackdrop({ item }: { item: RecentItem | null }) {
  const d = useDetails(item)
  const picture = item ? backdropOf(item, d) : null
  return <SpotlightPicture url={picture?.url} soft={picture?.soft ?? false} snap={picture?.snap} />
}

/** A banner's picture (a game's, or the Video tab's): a new one fades in over the last once it's loaded, so it never flashes. */
export function SpotlightPicture({ url, soft, snap = false }: { url: string | undefined; soft: boolean; snap?: boolean }) {
  const [layers, setLayers] = useState<Layer[]>([])
  useEffect(() => {
    if (!url) return
    let live = true
    const img = new Image()
    img.src = url
    img
      .decode()
      .catch(() => undefined)
      .then(() => {
        // The one before stays under it while it fades in; older ones go.
        if (live) setLayers((now) => (now[now.length - 1]?.url === url ? now : [...now.slice(-1), { url, soft, snap, key: ++layerKey }]))
      })
    return () => {
      live = false
    }
  }, [url, soft, snap])
  return (
    <div className="spotlight-backdrop" aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.key} className={`spotlight-picture${layer.soft ? ' soft' : ''}${layer.snap ? ' snap' : ''}`} style={{ backgroundImage: `url("${layer.url}")` }} />
      ))}
      <div className="spotlight-shade" />
    </div>
  )
}

/**
 * The Shelf's caption, over its picture: on the left a line about the game (console, year, genre,
 * maker, players, rating), a synopsis (the first sentences of its description, from ES-DE or the
 * Steam store) and when it was played; on the right its logo, big (or its name). Fades in afresh
 * for each game.
 */
export function ShelfCaption({ item, consoleName }: { item: RecentItem | null; consoleName?: string }) {
  const d = useDetails(item)
  const [logoFailed, setLogoFailed] = useState<string | null>(null)
  if (!item) return null
  const logo = d.logo && logoFailed !== d.logo ? d.logo : null
  const synopsis = synopsisOf(d.description)
  return (
    <div className="shelf-caption" key={item.id}>
      <div className="shelf-about">
        <p className="shelf-facts">{shelfFactsOf(item, consoleName, d).join('  ·  ')}</p>
        {synopsis && <p className="shelf-synopsis">{synopsis}</p>}
        <p className="shelf-play">{shelfPlayOf(item).join('  ·  ')}</p>
      </div>
      <div className="shelf-mark">
        {logo ? (
          <img className="shelf-logo" src={logo} alt={item.title} onError={() => setLogoFailed(logo)} />
        ) : (
          <h2 className="shelf-title display">{item.title}</h2>
        )}
      </div>
    </div>
  )
}
