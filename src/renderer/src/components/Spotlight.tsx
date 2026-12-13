import { type ReactNode, useEffect, useState } from 'react'
import type { RecentItem, SpotlightDetails } from '../../../shared/types'
import { backdropOf, type PictureMode, shelfFactsOf, synopsisOf } from './spotlightParts'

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

/** Whose details changed since asked (a Steam trailer arrived): forgotten, and the hooks showing them ask again. */
const changed = new Set<(id: string) => void>()
window.steamtv.onSpotlightChanged?.((id) => {
  known.delete(id)
  for (const hear of changed) hear(id)
})

/** The item's details, once the cursor's settled on it ({} until then, and for ones without). */
function useDetails(item: RecentItem | null): SpotlightDetails {
  return useDetailsState(item)[0]
}

/** The item's details and whether they've arrived yet (the logo's place waits for them, rather than showing the name first). */
export function useDetailsState(item: RecentItem | null): [SpotlightDetails, boolean] {
  const [shown, setShown] = useState<{ id: string; details: SpotlightDetails } | null>(null)
  const [fresh, setFresh] = useState(0)
  useEffect(() => {
    if (!item) return
    const hear = (id: string): void => (id === item.id ? setFresh((n) => n + 1) : undefined)
    changed.add(hear)
    return () => void changed.delete(hear)
  }, [item])
  useEffect(() => {
    if (!item) return
    let live = true
    const timer = setTimeout(() => details(item.id).then((d) => live && setShown({ id: item.id, details: d })), SETTLE_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [item, fresh])
  return shown && item && shown.id === item.id ? [shown.details, true] : [{}, false]
}

interface Layer {
  url: string
  soft: boolean
  snap: boolean
  poster: boolean
  key: number
}

let layerKey = 0

/** The banner's picture for a game: its hero, else a screenshot of it in play, else its own art softened. */
export function SpotlightBackdrop({ item, mode = 'art' }: { item: RecentItem | null; mode?: PictureMode }) {
  const d = useDetails(item)
  const picture = item ? backdropOf(item, d, mode) : null
  return (
    <SpotlightPicture url={picture?.url} soft={picture?.soft ?? false} snap={picture?.snap} poster={picture?.poster}>
      {mode === 'video' && d.video && item && <ShelfVideo key={item.id} url={d.video} />}
    </SpotlightPicture>
  )
}

/** A game's gameplay clip, muted and looping, over its picture: faded in once it's playing, so the picture shows until then. */
function ShelfVideo({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false)
  return <video className={`spotlight-video${playing ? ' in' : ''}`} src={url} autoPlay muted loop playsInline onPlaying={() => setPlaying(true)} />
}

/** A banner's picture: a new one fades in over the last once it's loaded, so it never flashes. A poster (box art) sits whole over its own colours, softened. */
export function SpotlightPicture({ url, soft, snap = false, poster = false, children }: { url: string | undefined; soft: boolean; snap?: boolean; poster?: boolean; children?: ReactNode }) {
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
        if (live) setLayers((now) => (now[now.length - 1]?.url === url && now[now.length - 1]?.poster === poster ? now : [...now.slice(-1), { url, soft, snap, poster, key: ++layerKey }]))
      })
    return () => {
      live = false
    }
  }, [url, soft, snap, poster])
  return (
    <div className="spotlight-backdrop" aria-hidden="true">
      {layers.map((layer) =>
        layer.poster ? (
          <div key={layer.key} className="spotlight-picture">
            <div className="spotlight-picture soft" style={{ backgroundImage: `url("${layer.url}")` }} />
            <div className="spotlight-poster" style={{ backgroundImage: `url("${layer.url}")` }} />
          </div>
        ) : (
          <div key={layer.key} className={`spotlight-picture${layer.soft ? ' soft' : ''}${layer.snap ? ' snap' : ''}`} style={{ backgroundImage: `url("${layer.url}")` }} />
        )
      )}
      {children}
      <div className="spotlight-shade" />
    </div>
  )
}

/**
 * The Shelf's caption, over its picture: on the left the game's name, a line about it (console,
 * year, genre, maker, players, when it was played and for how long) and a synopsis (the first
 * sentences of its description, from ES-DE or the Steam store); on the right its logo, big. The
 * logo's place stays empty until the details are in and the logo has loaded (no name flashing up
 * first); only a game with no logo shows its name there, in the display font's Bold.
 */
export function ShelfCaption({ item, consoleName }: { item: RecentItem | null; consoleName?: string }) {
  const [d, ready] = useDetailsState(item)
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  if (!item) return null
  const logo = d.logo && failed !== d.logo ? d.logo : null
  const synopsis = synopsisOf(d.description)
  return (
    <div className="shelf-caption" key={item.id}>
      <div className="shelf-about">
        <h2 className="shelf-name display">{item.title}</h2>
        <p className="shelf-facts">{shelfFactsOf(item, consoleName, d).join('  ·  ')}</p>
        {synopsis && <p className="shelf-synopsis">{synopsis}</p>}
      </div>
      <div className="shelf-mark">
        {logo ? (
          <img className={`shelf-logo${loaded === logo ? ' in' : ''}`} src={logo} alt={item.title} onLoad={() => setLoaded(logo)} onError={() => setFailed(logo)} />
        ) : ready ? (
          <p className="shelf-title display">{item.title}</p>
        ) : null}
      </div>
    </div>
  )
}
