// ScreenScraper's developer credentials (devid/devpassword: which app is asking), as against each user's own
// account (ssid/sspassword: whose quota it counts against). They aren't in the source: electron.vite.config.ts
// puts them into builds made on the author's machine, XORed with a random key, so neither the repo nor the app
// holds them as plain text. A build from the public source has none, and the ScreenScraper scraper stays off.

declare const __SS_DEV__: { k: number[]; u: number[]; p: number[] } | null | undefined

export interface ScreenScraperDev {
  devid: string
  devpassword: string
}

/** Undoes the build's XOR: each byte with the key's byte at the same place (the key repeating). */
export function unscramble(bytes: number[], key: number[]): string {
  return Buffer.from(bytes.map((b, i) => b ^ key[i % key.length])).toString('utf8')
}

/** This build's developer credentials, or null when it has none (a build from source, tests). */
export function screenScraperDev(): ScreenScraperDev | null {
  const scrambled = typeof __SS_DEV__ === 'undefined' ? null : __SS_DEV__
  if (!scrambled) return null
  return { devid: unscramble(scrambled.u, scrambled.k), devpassword: unscramble(scrambled.p, scrambled.k) }
}
