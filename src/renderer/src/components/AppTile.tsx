import type { AppItem } from '../../../shared/types'
import { startLaunch } from '../launch'
import { APP_SETUP_EVENT } from './AppSetupDialog'
import { BROWSER_EVENT } from './BrowserApp'
import { TERMINAL_EVENT } from './TerminalApp'
import { CLAUDE_EVENT } from './ClaudeApp'
import { FILES_EVENT } from './FilesApp'
import { TRANSLATOR_EVENT } from './TranslatorApp'

/** vaporTV's own apps, by id: the event that opens each. */
const BUILTIN_EVENTS: Record<string, string> = { files: FILES_EVENT, claude: CLAUDE_EVENT, browser: BROWSER_EVENT, terminal: TERMINAL_EVENT, translator: TRANSLATOR_EVENT }

export function AppTile({
  app,
  isDefault,
  showFavorite = false,
  onFocus
}: {
  app: AppItem
  isDefault: boolean
  /** Mark favorites with a star (the Apps tab; on Home they all are). */
  showFavorite?: boolean
  onFocus?: () => void
}) {
  const needsSetup = app.state ? !app.state.ready : false
  return (
    <button
      className={`app-tile${needsSetup ? ' needs-setup' : ''}`}
      tabIndex={-1}
      data-focusable=""
      {...(isDefault ? { 'data-focus-default': '' } : {})}
      aria-label={app.name}
      data-app-id={app.id}
      onFocus={onFocus}
      onClick={(e) =>
        needsSetup
          ? window.dispatchEvent(new CustomEvent(APP_SETUP_EVENT, { detail: { app, tile: e.currentTarget } }))
          : app.id in BUILTIN_EVENTS
            ? // Part of vaporTV: opens over the screen rather than launching.
              window.dispatchEvent(new CustomEvent(BUILTIN_EVENTS[app.id], { detail: e.currentTarget }))
            : startLaunch('app', app.id, app.name, `${app.name} isn't set up on this computer yet`)
      }
    >
      {app.tile ? (
        <img src={app.tile} alt="" />
      ) : (
        // No art yet (it comes from SteamGridDB, with a key): its name over vaporTV's static.
        <span className="app-tile-name display">
          <span className="no-art-band">{app.name}</span>
        </span>
      )}
      {needsSetup && <span className="app-setup-badge display">Set up</span>}
      {showFavorite && app.favorite && (
        <span className="favorite-star" aria-label="Favourite">
          ★
        </span>
      )}
    </button>
  )
}
