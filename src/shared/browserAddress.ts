// What the browser's address bar makes of what's typed: an address to go to, or a search.

export const SEARCH_URL = 'https://duckduckgo.com/?q='

/** Domains and hosts look like this: a dot and something after it, no spaces (or localhost). */
const HOSTLIKE = /^(localhost|(\d{1,3}\.){3}\d{1,3}|[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.[\p{L}]{2,})(:\d+)?(\/.*)?$/u

export function addressFor(typed: string): string {
  const text = typed.trim()
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  if (!/\s/.test(text) && HOSTLIKE.test(text)) return `https://${text}`
  return SEARCH_URL + encodeURIComponent(text)
}

/** A page's address as the toolbar shows it: the site, without https:// or www. */
export function shortAddress(url: string): string {
  try {
    const u = new URL(url)
    return u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname)
  } catch {
    return url
  }
}
