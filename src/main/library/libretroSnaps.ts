import { nativeImage } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { EmulatedGame } from './emulated'
import { libretroAvailable, libretroCover } from './libretroThumbnails'
import { ART_CACHE } from './steamgriddb'
import { gitHubLink } from './webImages'

// A console game's in-game screenshot from the libretro thumbnails (their Named_Snaps, named as the
// box art is), for a banner where the game has no wide hero art: Slate's Shelf and Hero on Home, and
// a tab's Spotlight. Fetched the first time it's wanted, then kept beside the game's other art.

/** A game with no screenshot is looked for again after this long (the collection keeps growing). */
const MISS_RETRY = 14 * 24 * 60 * 60 * 1000
const MAX_BYTES = 8 * 1024 * 1024

const snapFile = (game: EmulatedGame): string => join(ART_CACHE, `${game.artKey}-snap.png`)
const missFile = (game: EmulatedGame): string => join(ART_CACHE, `${game.artKey}-snap.none`)

const asking = new Map<string, Promise<string | null>>()

/** The game's screenshot (a file path), fetched if it isn't kept yet; null when there's none. */
export function libretroSnap(game: EmulatedGame): Promise<string | null> {
  let pending = asking.get(game.artKey)
  if (!pending) {
    pending = findSnap(game)
      .catch(() => null)
      .finally(() => asking.delete(game.artKey))
    asking.set(game.artKey, pending)
  }
  return pending
}

async function findSnap(game: EmulatedGame): Promise<string | null> {
  const file = snapFile(game)
  if (existsSync(file)) return file
  const miss = missFile(game)
  if (existsSync(miss) && Date.now() - (await stat(miss)).mtimeMs < MISS_RETRY) return null
  // Offline (or the listings missing), every game would look like a miss: asked again later.
  if (!(await libretroAvailable(game.platform))) return null
  // The box art the game matched names its screenshot too, in the set's Named_Snaps.
  const cover = await libretroCover(game)
  const bytes = cover && (await download(cover.url.replace('/Named_Boxarts/', '/Named_Snaps/')))
  await mkdir(ART_CACHE, { recursive: true })
  if (!bytes) {
    // No box art matched, or no screenshot for it: remembered, so it isn't asked for every time.
    await writeFile(miss, '')
    return null
  }
  await writeFile(file, bytes)
  return file
}

/** A picture's bytes, following a GitHub link (one region's screenshot standing in for another's) once; null for none. */
async function download(url: string, followed = false): Promise<Buffer | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`libretro snap ${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > MAX_BYTES) return null
  const link = gitHubLink(url, bytes)
  if (link) return followed ? null : download(link, true)
  return nativeImage.createFromBuffer(bytes).isEmpty() ? null : bytes
}
