import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// VAPORTV_PUBLIC=1 builds the public release, without the extras (see src/shared/build.ts).
const define = { __VAPORTV_EXTRAS__: JSON.stringify(process.env.VAPORTV_PUBLIC !== '1') }

// The key the console models are encrypted with (scripts/private-assets.mjs makes it, beside them, outside the
// repo); empty in a build without them.
const modelKeyFile = join(homedir(), '.config', 'vaportv', 'model-key')
const modelKey = existsSync(modelKeyFile) ? readFileSync(modelKeyFile, 'utf8').trim() : ''

// ScreenScraper's developer credentials, which only builds made on the author's machine carry: they live outside the
// repo, in ~/.config/vaportv/screenscraper-dev.json ({ "devid": "…", "devpassword": "…" }), or in
// $SCREENSCRAPER_DEVID / $SCREENSCRAPER_DEVPASSWORD. The build XORs them with a fresh random key so they're never
// plain text in the app (see src/main/library/screenscraperDev.ts); null without them, and the scraper is off.
function screenScraperDev(): { k: number[]; u: number[]; p: number[] } | null {
  const file = join(homedir(), '.config', 'vaportv', 'screenscraper-dev.json')
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const devid: string = process.env.SCREENSCRAPER_DEVID ?? saved.devid ?? ''
  const devpassword: string = process.env.SCREENSCRAPER_DEVPASSWORD ?? saved.devpassword ?? ''
  if (!devid || !devpassword) return null
  const k = [...randomBytes(32)]
  const xor = (text: string): number[] => [...Buffer.from(text, 'utf8')].map((b, i) => b ^ k[i % k.length])
  return { k, u: xor(devid), p: xor(devpassword) }
}

// package.json's `dependencies` are left out of main's bundle and shipped as node_modules in
// the AppImage, so only what main loads at runtime goes there (qrcode). Everything else is a
// devDependency: Vite bundles it, and the AppImage doesn't carry a second copy.
export default defineConfig({
  main: { define: { ...define, __SS_DEV__: JSON.stringify(screenScraperDev()) } },
  preload: {
    build: {
      rollupOptions: {
        // pistonTV's own, and the one that runs in the web browser's pages (sandboxed: each must
        // stay one file, so they share nothing but electron).
        input: { index: resolve('src/preload/index.ts'), browserGuest: resolve('src/preload/browserGuest.ts') }
      }
    }
  },
  renderer: {
    define: { ...define, __MODEL_KEY__: JSON.stringify(modelKey) },
    plugins: [react()]
  }
})
