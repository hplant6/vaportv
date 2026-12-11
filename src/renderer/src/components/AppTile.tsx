import type { ReactNode } from 'react'
import type { AppItem } from '../../../shared/types'
import { startLaunch } from '../launch'
import { APP_SETUP_EVENT } from './AppSetupDialog'
import { BROWSER_EVENT } from './BrowserApp'
import { TERMINAL_EVENT } from './TerminalApp'
import { CLAUDE_EVENT } from './ClaudeApp'
import { FILES_EVENT } from './FilesApp'
import { TRANSLATOR_EVENT } from './TranslatorApp'

/**
 * pistonTV's own tools shown as the empty cards are (their name lit, a faint giant copy behind) with
 * a line icon in the corner, whatever tile they have (Henry 2026-12-06): stroked in currentColor.
 */
const TOOL_ICONS: Record<string, ReactNode> = {
  browser: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9M12 3c-2.6 2.6-3.9 5.6-3.9 9s1.3 6.4 3.9 9" />
    </>
  ),
  terminal: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
      <path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5" />
    </>
  ),
  files: <path d="M3 7.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9.5a2 2 0 0 0-2-2h-7l-2-2.5H5a2 2 0 0 0-2 2z" />
}

/** pistonTV's own apps, by id: the event that opens each. */
const BUILTIN_EVENTS: Record<string, string> = { files: FILES_EVENT, claude: CLAUDE_EVENT, browser: BROWSER_EVENT, terminal: TERMINAL_EVENT, translator: TRANSLATOR_EVENT }

/** pistonTV's own tools (they open over the screen rather than launching). */
export const isBuiltinApp = (id: string): boolean => id in BUILTIN_EVENTS

/** Opens an app as its tile does: its setup first if it needs one, a tool over the screen, else a launch. */
export function openApp(app: AppItem, from: HTMLElement): void {
  const needsSetup = app.state ? !app.state.ready : false
  if (needsSetup) window.dispatchEvent(new CustomEvent(APP_SETUP_EVENT, { detail: { app, tile: from } }))
  else if (app.id in BUILTIN_EVENTS) window.dispatchEvent(new CustomEvent(BUILTIN_EVENTS[app.id], { detail: from }))
  else startLaunch('app', app.id, app.name, `${app.name} isn't set up on this computer yet`)
}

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
      onClick={(e) => openApp(app, e.currentTarget)}
    >
      {TOOL_ICONS[app.id] ? (
        <span className="app-tile-name app-tile-tool display">
          <span className="no-art-band" data-title={app.name}>{app.name}</span>
          <svg className="app-tool-icon" viewBox="0 0 24 24" aria-hidden="true">
            {TOOL_ICONS[app.id]}
          </svg>
        </span>
      ) : app.tile ? (
        <img src={app.tile} alt="" />
      ) : (
        // No art yet (it comes from SteamGridDB, with a key): its name over pistonTV's static.
        <span className="app-tile-name display">
          <span className="no-art-band" data-title={app.name}>{app.name}</span>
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
