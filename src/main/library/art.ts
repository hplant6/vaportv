import { net, protocol } from 'electron'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mediaType, serveMedia } from './mediaRange'

// Local art (Steam's library cache, custom grid images) is served to the page
// through this scheme rather than file://, and only from the allowed roots.
const SCHEME = 'steamtv-art'

export function artUrl(path: string): string {
  return `${SCHEME}://local/${encodeURIComponent(path)}`
}

/** Call before app ready, once: Electron takes one list of schemes, so `others` (Emby's) go in with it. */
export function registerArtScheme(others: Electron.CustomScheme[] = []): void {
  // stream: audio/video elements (background music) can only play from a scheme marked streamable.
  // corsEnabled: the Music app's visualizer reads songs through Web Audio (mediaRange adds the header).
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, stream: true, corsEnabled: true } }, ...others])
}

/** Call after app ready. `roots` returns the directories art may come from; `alsoAllowed`, single files besides. */
export function handleArtScheme(roots: () => string[], alsoAllowed: (path: string) => boolean = () => false): void {
  protocol.handle(SCHEME, (request) => {
    const path = resolve(decodeURIComponent(new URL(request.url).pathname.slice(1)))
    const allowed = roots().some((root) => path.startsWith(resolve(root) + sep)) || alsoAllowed(path)
    if (!allowed) return new Response('not found', { status: 404 })
    // Audio and video with byte ranges, so they can seek and loop; pictures as they are.
    const type = mediaType(path)
    if (type) return serveMedia(path, type, request.headers.get('range'))
    // Pictures with the header WebGL needs to draw them (list view's 3D box takes the cover as a
    // texture; the page's origin isn't this scheme's), as mediaRange's audio and video have.
    return net.fetch(pathToFileURL(path).toString()).then((response) => {
      const headers = new Headers(response.headers)
      headers.set('Access-Control-Allow-Origin', '*')
      return new Response(response.body, { status: response.status, headers })
    })
  })
}
