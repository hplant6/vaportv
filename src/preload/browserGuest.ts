import { ipcRenderer } from 'electron'
import { nextTarget, type Box, type NavDirection } from '../shared/spatialNav'

// Runs in each page of the web browser (sandboxed, isolated from the page's own scripts). It
// talks only to pistonTV's browser screen (sendToHost / the webview's send):
//  - 'nav' (direction): the D-pad. Highlights the nearest link, button or field that way and
//    answers 'target' with its centre (page CSS pixels), so the cursor can go there; with
//    nothing that way, scrolls instead.
//  - 'unmark': the stick moved, so the highlight goes.
//  - 'set-text' (text, submit): what the on-screen keyboard typed, into the field being edited.
// It reports 'edit' when a text field is clicked (not when a page focuses one on its own as it
// loads, so the keyboard doesn't jump up uninvited).

const MARK = 'data-vaportv-focus'
const FOCUSABLE =
  'a[href], area[href], button, input:not([type=hidden]), select, textarea, summary, iframe, [contenteditable=""], [contenteditable=true], [role=button], [role=link], [role=menuitem], [role=tab], [role=checkbox], [role=option], [tabindex]:not([tabindex="-1"])'
const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number'])
let marked: HTMLElement | null = null
let editing: HTMLElement | null = null

function addStyle(): void {
  const style = document.createElement('style')
  style.textContent = `[${MARK}] { outline: 4px solid #ffb44a !important; outline-offset: 3px !important; border-radius: 4px; }`
  document.documentElement.appendChild(style)
}

function visible(el: HTMLElement, rect: DOMRect): boolean {
  if (rect.width < 2 || rect.height < 2) return false
  if ((el as HTMLButtonElement).disabled) return false
  const style = getComputedStyle(el)
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05
}

/** Every focusable thing, including inside components' open shadow roots (Reddit, YouTube are built of them). */
function focusables(root: Document | ShadowRoot, out: HTMLElement[] = []): HTMLElement[] {
  out.push(...root.querySelectorAll<HTMLElement>(FOCUSABLE))
  for (const el of root.querySelectorAll<HTMLElement>('*')) if (el.shadowRoot) focusables(el.shadowRoot, out)
  return out
}

function candidates(): { el: HTMLElement; box: Box }[] {
  const out: { el: HTMLElement; box: Box }[] = []
  const h = window.innerHeight
  const big = window.innerWidth * h * 0.45
  for (const el of focusables(document)) {
    const rect = el.getBoundingClientRect()
    // On screen or within a screen of it: further away is reached by scrolling.
    if (rect.bottom < -h || rect.top > 2 * h || rect.right < 0 || rect.left > window.innerWidth) continue
    // Not a whole section that happens to be focusable: what's in it is what you'd want.
    if (rect.width * rect.height > big) continue
    if (!visible(el, rect)) continue
    out.push({ el, box: { x: rect.left, y: rect.top, w: rect.width, h: rect.height } })
  }
  return out
}

function mark(el: HTMLElement | null): void {
  marked?.removeAttribute(MARK)
  marked = el
  el?.setAttribute(MARK, '')
}

function boxOf(el: HTMLElement): Box {
  const r = el.getBoundingClientRect()
  return { x: r.left, y: r.top, w: r.width, h: r.height }
}

function sendTarget(el: HTMLElement): void {
  const b = boxOf(el)
  // Never under the edge of the view: the cursor goes to the part that's showing.
  const x = Math.min(Math.max(b.x + b.w / 2, 4), window.innerWidth - 4)
  const y = Math.min(Math.max(b.y + Math.min(b.h / 2, 24), 4), window.innerHeight - 4)
  ipcRenderer.sendToHost('target', x, y)
}

function nav(direction: NavDirection): void {
  const all = candidates()
  const from = marked?.isConnected ? boxOf(marked) : null
  const view: Box = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }
  const next = nextTarget(
    all.map((c) => c.box),
    from,
    direction,
    view
  )
  if (next !== null) {
    const el = all[next].el
    mark(el)
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    sendTarget(el)
    return
  }
  // Nothing that way on or near the screen: scroll the page that way instead.
  const step = direction === 'up' || direction === 'down' ? window.innerHeight * 0.6 : window.innerWidth * 0.6
  const dx = direction === 'left' ? -step : direction === 'right' ? step : 0
  const dy = direction === 'up' ? -step : direction === 'down' ? step : 0
  ;(document.scrollingElement ?? document.documentElement).scrollBy({ left: dx, top: dy, behavior: 'smooth' })
  ipcRenderer.sendToHost('scrolled')
}

function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type) && !el.readOnly && !el.disabled
  return (el as HTMLElement).isContentEditable
}

function fieldValue(el: HTMLElement): string {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : el.innerText
}

function fieldLabel(el: HTMLElement): string {
  const own = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title')
  if (own) return own
  const id = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
  return (id && id.textContent?.trim()) || el.closest('label')?.textContent?.trim() || ''
}

/** Types into the field the way a person would, so pages built on frameworks (React's value tracking) see it. */
function setText(text: string, submit: boolean): void {
  const el = editing
  if (!el?.isConnected) return
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, text)
  } else {
    el.innerText = text
  }
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  if (!submit) return
  const init = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }
  const handled = !el.dispatchEvent(new KeyboardEvent('keydown', init))
  el.dispatchEvent(new KeyboardEvent('keypress', init))
  el.dispatchEvent(new KeyboardEvent('keyup', init))
  const form = (el as HTMLInputElement).form
  if (!handled && form && el instanceof HTMLInputElement) form.requestSubmit()
}

window.addEventListener('DOMContentLoaded', addStyle)

/** What has the focus, looking inside components' shadow roots. */
function deepActive(): Element | null {
  let el: Element | null = document.activeElement
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
  return el
}

function startEditing(el: HTMLElement): void {
  editing = el
  const secret = el instanceof HTMLInputElement && el.type === 'password'
  ipcRenderer.sendToHost('edit', { value: fieldValue(el), label: fieldLabel(el), secret })
}

// A click on a text field (or on something that then focuses one, like a search icon that opens
// a box) brings up the keyboard. The click, not the focus: pistonTV keeps the window's focus, and
// a page without it gets no focus events.
window.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted) return
    const target = event.composedPath()[0] as Element
    setTimeout(() => {
      const field = isTextField(target) ? target : deepActive()
      if (isTextField(field)) startEditing(field)
    }, 120)
  },
  true
)

ipcRenderer.on('nav', (_event, direction: NavDirection) => nav(direction))
ipcRenderer.on('unmark', () => mark(null))
ipcRenderer.on('set-text', (_event, text: string, submit: boolean) => setText(text, submit))
