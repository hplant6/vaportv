import { app, ipcMain, session, type WebContents } from 'electron'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { BrowserVisit } from '../shared/types'

// The web browser (a built-in app): pages load in a <webview> on pistonTV's own screen, so its
// cursor, toolbar and on-screen keyboard can sit over them. Pages get their own session (cookies
// and sign-ins kept, apart from pistonTV's), no Node, no other windows (a new window opens in the
// same view), no downloads, and none of the permissions a page might ask for beyond going full
// screen. The renderer side is components/BrowserApp.tsx; preload/browserGuest.ts runs in pages.

export const BROWSER_PARTITION = 'persist:browser'
const FILE = join(homedir(), '.config', 'steamtv', 'browser.json')
const MAX_RECENT = 24

/** Only these load in the browser: no file:, no chrome:, no app's own schemes. */
export function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || url === 'about:blank'
}

/**
 * The browser's user agent: Electron's, without "Electron/…" and the app's own name, so sites
 * (sign-ins especially) see an ordinary Chrome on Linux.
 */
export function plainUserAgent(ua: string): string {
  return ua
    .replace(/\s(Electron|steamtv|pistonTV|vaportv)\/\S+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Adds a visit to the front of the recent sites: one entry per page, newest first, at most MAX_RECENT. */
export function noteVisitIn(recent: BrowserVisit[], visit: BrowserVisit): BrowserVisit[] {
  if (!isWebUrl(visit.url) || visit.url === 'about:blank') return recent
  return [visit, ...recent.filter((v) => v.url !== visit.url)].slice(0, MAX_RECENT)
}

interface Saved {
  recent: BrowserVisit[]
}

async function load(): Promise<Saved> {
  try {
    const saved = JSON.parse(await readFile(FILE, 'utf8')) as Partial<Saved>
    return { recent: Array.isArray(saved.recent) ? saved.recent : [] }
  } catch {
    return { recent: [] }
  }
}

async function save(saved: Saved): Promise<void> {
  await mkdir(dirname(FILE), { recursive: true })
  await writeFile(FILE, JSON.stringify(saved, null, 2))
}

/** A page in the browser: windows it opens load in the same view, and it only goes to web addresses. */
function guardPage(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) void contents.loadURL(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    if (!isWebUrl(url)) event.preventDefault()
  })
}

export function registerBrowser(log: (line: string) => void): void {
  app.whenReady().then(() => {
    const pages = session.fromPartition(BROWSER_PARTITION)
    pages.setUserAgent(plainUserAgent(pages.getUserAgent()))
    pages.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'fullscreen'))
    pages.setPermissionCheckHandler((_contents, permission) => permission === 'fullscreen')
    pages.on('will-download', (event, item) => {
      log(`browser: download refused (${item.getMimeType() || 'unknown type'})`)
      event.preventDefault()
    })
  })

  app.on('web-contents-created', (_event, contents) => {
    // pistonTV's own window: a <webview> it adds gets the browser's settings and nothing else,
    // whatever the page asked for.
    contents.on('will-attach-webview', (event, prefs, params) => {
      if (params.partition !== BROWSER_PARTITION || !isWebUrl(params.src)) {
        event.preventDefault()
        return
      }
      prefs.preload = join(__dirname, '../preload/browserGuest.js')
      prefs.nodeIntegration = false
      prefs.nodeIntegrationInSubFrames = false
      prefs.contextIsolation = true
      prefs.sandbox = true
      prefs.webSecurity = true
      prefs.allowRunningInsecureContent = false
    })
    if (contents.getType() === 'webview') guardPage(contents)
  })

  ipcMain.handle('browser:recent', async () => (await load()).recent)
  ipcMain.handle('browser:visit', async (_event, visit: BrowserVisit) => {
    const saved = await load()
    saved.recent = noteVisitIn(saved.recent, { url: String(visit.url), title: String(visit.title ?? ''), at: Date.now() })
    await save(saved)
  })
  ipcMain.handle('browser:forget', async () => {
    await save({ recent: [] })
    await session.fromPartition(BROWSER_PARTITION).clearStorageData()
    await session.fromPartition(BROWSER_PARTITION).clearCache()
  })
}
