// Puts licensed assets that can't be in the public repo into the app being built: today,
// the plastic-wrap overlays Now playing lays over album covers (sleeves/*.webp, from
// Pixelbuddha's Plastic Wrap Texture Overlays, cut down to 1024 px; listed in sleeves.json;
// left out of the public release),
// Marvin Visions Big Bold (Atelier Triay), licensed to Henry for pistonTV, for headings,
// tabs and the clock; the console models some tabs' backdrops show (background/products.ts), and the handhelds' screens. They're kept
// outside the repo, in ~/.config/vaportv (the font cut down to Latin characters, as WOFF2),
// and copied to src/renderer/public/private/, which git ignores. Without them (anyone
// else's build) pistonTV uses its free fonts, and those tabs the usual backdrop.
//
// The models are optimised first (optimiseModel, below): duplicate textures merged and single-colour ones made
// plain colours, textures to WebP at their own size, geometry meshopt-compressed. A tenth to a thirtieth of the size, so they load that much sooner; the results are
// kept in ~/.cache/vaportv/models, so it's done once per model, not every build.
//
// The models ship encrypted (AES-256-GCM: a 12-byte IV, then the ciphertext and its tag) as .vtm, so the build
// doesn't hand out plain .glb files; background/product/scene.ts decrypts them. The key lives beside them in
// ~/.config/vaportv/model-key (made here the first time), never in the repo, and electron.vite.config.ts builds
// it into the renderer. It deters casual copying only: the key ships in the app.
//
//   node scripts/private-assets.mjs     (run by npm run dev / build / dist)
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createCipheriv, createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SOURCE = join(homedir(), '.config', 'vaportv')
const OUT = 'src/renderer/public/private'
const ASSETS = [
  { from: 'fonts/marvin-visions-big-bold.woff2', to: 'display.woff2', name: 'Marvin Visions Big Bold' },
  // Its other weights (Henry, 2026-12-04): Regular for titles outside the header bar, Medium for windows'
  // titles (Light until 2026-12-05), DemiBold for buttons. Check the licence covers them (a family licence) before a release.
  { from: 'fonts/marvin-visions-big-regular.otf', to: 'display-regular.otf', name: 'Marvin Visions Big Regular' },
  { from: 'fonts/marvin-visions-big-medium.otf', to: 'display-medium.otf', name: 'Marvin Visions Big Medium' },
  { from: 'fonts/marvin-visions-big-demibold.otf', to: 'display-demibold.otf', name: 'Marvin Visions Big DemiBold' },
  // The paper texture over the empty cards (Henry, 2026-12-05): his "cardboard-2" (800 px,
  // seamless) as light and dark specks on clear (each pixel's distance from the
  // mean grey as white or black, its alpha that distance), so it can lie on glass. WebP. (textures/noise.png, the film grain tried first, is kept there unused.)
  { from: 'textures/cardboard.webp', to: 'card-texture.webp', name: 'Card texture' },
  { from: 'models/ps3-slim.glb', to: 'ps3-slim.vtm', name: 'PS3 Slim model' },
  { from: 'models/switch.glb', to: 'switch.vtm', name: 'Switch model' },
  // Henry's Steam Machine (steammachine.blend), its faceplate woodgrain (his wood.png) at export.
  { from: 'models/steam-machine.glb', to: 'steam-machine.vtm', name: 'Steam Machine model', keepAttributes: true },
  { from: 'models/wii.glb', to: 'wii.vtm', name: 'Wii model' },
  { from: 'models/wiiu.glb', to: 'wiiu.vtm', name: 'Wii U model' },
  { from: 'models/n64.glb', to: 'n64.vtm', name: 'N64 model' },
  { from: 'models/xbox360.glb', to: 'xbox360.vtm', name: 'Xbox 360 model' },
  { from: 'models/gamecube.glb', to: 'gamecube.vtm', name: 'GameCube model' },
  { from: 'models/psp.glb', to: 'psp.vtm', name: 'PSP model' },
  { from: 'models/saturn.glb', to: 'saturn.vtm', name: 'Saturn model' },
  { from: 'models/dreamcast.glb', to: 'dreamcast.vtm', name: 'Dreamcast model' },
  { from: 'models/ps2.glb', to: 'ps2.vtm', name: 'PS2 model' },
  { from: 'models/psx.glb', to: 'psx.vtm', name: 'PlayStation model' },
  { from: 'models/snes.glb', to: 'snes.vtm', name: 'SNES model' },
  { from: 'models/steamdeck.glb', to: 'steamdeck.vtm', name: 'Steam Deck model' },
  { from: 'models/nes.glb', to: 'nes.vtm', name: 'NES model' },
  { from: 'models/genesis.glb', to: 'genesis.vtm', name: 'Genesis model' },
  { from: 'models/xbox.glb', to: 'xbox.vtm', name: 'Xbox model' },
  { from: 'models/arcade.glb', to: 'arcade.vtm', name: 'Arcade cabinet model' },
  // The Studio backdrop's arcade stick (background/StudioBackdrop.tsx).
  { from: 'models/arcade-8bitdo.glb', to: 'joystick.vtm', name: '8BitDo arcade stick model' },
  { from: 'models/neogeo.glb', to: 'neogeo.vtm', name: 'Neo Geo model' },
  { from: 'models/neogeocd.glb', to: 'neogeocd.vtm', name: 'Neo Geo CD model' },
  { from: 'models/apps-tv.glb', to: 'apps-tv.vtm', name: 'TV stand model' },
  // The pistonTV website's retro CRT (warm-studio.glb, its backdrop taken out): the Apps tab's model since 2026-12-11.
  { from: 'models/crt-tv.glb', to: 'apps-crt.vtm', name: 'CRT TV model' },
  // The keep case the list view's game boxes are built on (components/BoxStage.tsx): split from a BlenderKit set of PS5 cases; its Case recoloured per system at runtime.
  // keepAttributes: its insert has no texture (the app paints one), so prune would drop the UVs it's painted through;
  // and its parts are found by material name, so dedup mustn't merge the plain (identical) ones into one.
  { from: 'models/cases/dvd-case-black.glb', to: 'dvd-case.vtm', name: 'DVD case model', keepAttributes: true },
  { from: 'models/cases/jewel-case.glb', to: 'jewel-case.vtm', name: 'Jewel case model', keepAttributes: true },
  { from: 'models/cases/vhs-case.glb', to: 'vhs-case.vtm', name: 'VHS case model', keepAttributes: true },
  { from: 'models/cases/tv-flat.glb', to: 'tv-flat.vtm', name: 'Flat-screen TV model', keepAttributes: true },
  { from: 'models/cases/tv-crt80.glb', to: 'tv-crt80.vtm', name: 'Hitachi CRT TV model', keepAttributes: true, textureSize: 2048 },
  // The PVM: itshenry.me's (Cathode page) model, its KTX2 textures decoded to PNG for this pipeline, the screen re-mapped.
  { from: 'models/cases/tv-crt90.glb', to: 'tv-crt90.vtm', name: 'Sony PVM monitor model', keepAttributes: true, textureSize: 2048 },
  // The classic arcade games' upright cabinet (generic-arcade.blend, its Mortal Kombat art stripped, the controls kept).
  { from: 'models/cases/arcade-upright.glb', to: 'arcade-upright.vtm', name: 'Upright arcade cabinet model', keepAttributes: true, textureSize: 2048 },
  { from: 'models/gameboy.glb', to: 'gameboy.vtm', name: 'Game Boy model' },
  { from: 'models/gameboycolor.glb', to: 'gameboycolor.vtm', name: 'Game Boy Color model' },
  { from: 'models/gba.glb', to: 'gba.vtm', name: 'Game Boy Advance SP model' },
  { from: 'models/ps4.glb', to: 'ps4.vtm', name: 'PS4 model' },
  { from: 'models/psvita.glb', to: 'psvita.vtm', name: 'PS Vita model' },
  { from: 'models/lynx.glb', to: 'lynx.vtm', name: 'Atari Lynx model' },
  { from: 'models/nds.glb', to: 'nds.vtm', name: 'Nintendo DS Lite model' },
  { from: 'models/atari7800.glb', to: 'atari7800.vtm', name: 'Atari 7800 model' },
  { from: 'models/3ds.glb', to: '3ds.vtm', name: 'Nintendo 3DS model' },
  { from: 'models/gamegear.glb', to: 'gamegear.vtm', name: 'Game Gear model' },
  { from: 'models/sega32x.glb', to: 'sega32x.vtm', name: 'Genesis + 32X model' },
  { from: 'models/segacd.glb', to: 'segacd.vtm', name: 'Genesis + Sega CD model' },
  { from: 'models/tg16.glb', to: 'tg16.vtm', name: 'TurboGrafx-16 model' },
  { from: 'models/mastersystem.glb', to: 'mastersystem.vtm', name: 'Master System model' },
  { from: 'models/jaguar.glb', to: 'jaguar.vtm', name: 'Atari Jaguar model' },
  { from: 'models/apps.glb', to: 'apps.vtm', name: 'VHS tapes model' },
  { from: 'models/music.glb', to: 'music.vtm', name: 'Turntable model' },
  // What the handhelds' screens show (their home screens), laid on the models' screens.
  { from: 'screens/psp.jpg', to: 'screen-psp.jpg', name: 'PSP screen' },
  { from: 'screens/steamdeck.jpg', to: 'screen-steamdeck.jpg', name: 'Steam Deck screen' },
  { from: 'screens/switch.jpg', to: 'screen-switch.jpg', name: 'Switch screen' },
  { from: 'screens/arcade.jpg', to: 'screen-arcade.jpg', name: 'Arcade cabinet screen' },
  { from: 'screens/apps.jpg', to: 'screen-apps.jpg', name: 'Apps TV screen' },
  { from: 'screens/gameboy.jpg', to: 'screen-gameboy.jpg', name: 'Game Boy screen' },
  { from: 'screens/gameboycolor.jpg', to: 'screen-gameboycolor.jpg', name: 'Game Boy Color screen' },
  { from: 'screens/gba.jpg', to: 'screen-gba.jpg', name: 'Game Boy Advance screen' },
  { from: 'screens/lynx.jpg', to: 'screen-lynx.jpg', name: 'Atari Lynx screen' },
  { from: 'screens/nds-top.jpg', to: 'screen-nds-top.jpg', name: 'Nintendo DS top screen' },
  { from: 'screens/nds-bottom.jpg', to: 'screen-nds-bottom.jpg', name: 'Nintendo DS bottom screen' },
  { from: 'screens/3ds-top.jpg', to: 'screen-3ds-top.jpg', name: 'Nintendo 3DS top screen' },
  { from: 'screens/3ds-bottom.jpg', to: 'screen-3ds-bottom.jpg', name: 'Nintendo 3DS bottom screen' },
  { from: 'screens/gamegear.jpg', to: 'screen-gamegear.jpg', name: 'Game Gear screen' }
]

const KEY_FILE = join(SOURCE, 'model-key')

/** The models' key (32 bytes, as hex), made the first time there are models to encrypt. */
async function modelKey() {
  if (!existsSync(KEY_FILE)) await writeFile(KEY_FILE, randomBytes(32).toString('hex') + '\n', { mode: 0o600 })
  return Buffer.from((await readFile(KEY_FILE, 'utf8')).trim(), 'hex')
}

async function encrypt(data, to, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(data), cipher.final()])
  await writeFile(to, Buffer.concat([iv, body, cipher.getAuthTag()]))
}

/** Change to optimise every model again (new settings below). */
const OPTIMISE_VERSION = 2
const CACHE = join(homedir(), '.cache', 'vaportv', 'models')

/**
 * `from` (a .glb) optimised: textures that are copies of another merged, and those of one colour made that
 * colour (the Wii had 41 textures, 17 different); textures to WebP at their own resolution (normal maps at quality 95,
 * the rest at the encoder's default), geometry meshopt-compressed with finer than default
 * positions and normals, so curved surfaces' highlights don't band. Nothing simplified.
 */
/** `textureSize`: its textures no bigger than this square (a model with 4K maps, small on screen). */
async function optimiseModel(from, keepAttributes = false, textureSize = 0) {
  const source = await readFile(from)
  const hash = createHash('sha256').update(source).update(`v${OPTIMISE_VERSION}${keepAttributes ? '+attributes+names' : ''}${textureSize ? `+${textureSize}` : ''}`).digest('hex').slice(0, 16)
  const cached = join(CACHE, `${hash}.glb`)
  if (existsSync(cached)) return readFile(cached)
  const [{ NodeIO }, { ALL_EXTENSIONS }, { dedup, prune, textureCompress, meshopt }, { MeshoptEncoder, MeshoptDecoder }, { default: sharp }] = await Promise.all([
    import('@gltf-transform/core'),
    import('@gltf-transform/extensions'),
    import('@gltf-transform/functions'),
    import('meshoptimizer'),
    import('sharp')
  ])
  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.readBinary(new Uint8Array(source))
  await doc.transform(
    dedup({ keepUniqueNames: keepAttributes }),
    prune({ keepSolidTextures: false, keepAttributes }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!normalTexture$)/, ...(textureSize && { resize: [textureSize, textureSize] }) }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normalTexture$/, quality: 95, ...(textureSize && { resize: [textureSize, textureSize] }) }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12 })
  )
  const out = Buffer.from(await io.writeBinary(doc))
  await mkdir(CACHE, { recursive: true })
  await writeFile(cached, out)
  return out
}

await rm(OUT, { recursive: true, force: true })
const found = ASSETS.filter((asset) => existsSync(join(SOURCE, asset.from)))
if (found.length) await mkdir(OUT, { recursive: true })
const key = found.some((asset) => asset.to.endsWith('.vtm')) ? await modelKey() : null
for (const asset of found) {
  if (asset.to.endsWith('.vtm')) await encrypt(await optimiseModel(join(SOURCE, asset.from), asset.keepAttributes, asset.textureSize), join(OUT, asset.to), key)
  else await copyFile(join(SOURCE, asset.from), join(OUT, asset.to))
}
// The cover sleeves: whichever are there, and a list of them for the app to choose from. Not
// in the public release (VAPORTV_PUBLIC=1): their licence is for using them, not handing them out.
const sleevesDir = join(SOURCE, 'sleeves')
const sleeves = process.env.VAPORTV_PUBLIC !== '1' && existsSync(sleevesDir) ? (await readdir(sleevesDir)).filter((f) => f.endsWith('.webp')).sort() : []
if (sleeves.length) {
  await mkdir(join(OUT, 'sleeves'), { recursive: true })
  for (const f of sleeves) await copyFile(join(SOURCE, 'sleeves', f), join(OUT, 'sleeves', f))
  await writeFile(join(OUT, 'sleeves.json'), JSON.stringify(sleeves.map((f) => `sleeves/${f}`)) + '\n')
  found.push({ name: `${sleeves.length} cover sleeves` })
}
// Blank cases' looks (Henry 2026-12-12), for a game or film with no cover, each folder listed for the app to pick from (by title):
//   vhs-blanks: four of the stock prints from the VHS model (vaportv-site's vhs.glb: real tape brands' sleeves, and one
//     unbranded), baked into the list view's sleeve layout (back | spine | front | inside).
//   box-papers: Henry's black card texture (henry-texture.png, cut to 1600 px), a cartridge game's plain black box.
//   record-blanks: Henry's worn black LP jacket (vinyl-1.png, 1024 px, its torn edges see-through), an album's.
//   jewel-spines: Henry's prints behind a clear jewel case spine bar (2026-12-13; game\textures): PlayStation's, and
//     Dreamcast's white and black (picked by the cover), by name.
//   stickers: Henry's stickers for the blank cases (2026-12-13; game\stickers): badge-*, price-*, no-box-* (stickers.ts).
// None in the public release (VAPORTV_PUBLIC=1).
for (const [dir, name] of [['vhs-blanks', 'blank VHS sleeves'], ['box-papers', 'black box papers'], ['record-blanks', 'blank record jackets'], ['jewel-spines', 'jewel case spine prints'], ['stickers', 'blank case stickers']]) {
  const from = join(SOURCE, dir)
  const files = process.env.VAPORTV_PUBLIC !== '1' && existsSync(from) ? (await readdir(from)).filter((f) => f.endsWith('.webp')).sort() : []
  if (!files.length) continue
  await mkdir(join(OUT, dir), { recursive: true })
  for (const f of files) await copyFile(join(from, f), join(OUT, dir, f))
  await writeFile(join(OUT, `${dir}.json`), JSON.stringify(files.map((f) => `${dir}/${f}`)) + '\n')
  found.push({ name: `${files.length} ${name}` })
}
console.log(`private assets: ${found.map((asset) => asset.name).join(', ') || 'none (free fonts only)'}`)
