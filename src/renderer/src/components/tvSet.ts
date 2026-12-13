import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadModel } from '../background/product/scene'

// The television a game's clip plays on (Henry 2026-12-12): with Game art showing the clip, the stage pulls back
// to a TV with the case stood in front of it; poster only, the big case alone as before. One set per era (Henry):
// the 80s' systems on a Hitachi CRT, the 90s' on a Sony PVM monitor, the 2000s' on a flat screen. Private models,
// each exported with its screen mapped edge to edge.

export type TvKind = 'flat' | 'crt80' | 'crt90' | 'cabinet' | 'upright' | 'gameboy' | 'gameboycolor' | 'gba' | 'nds' | 'n3ds' | 'gamegear' | 'lynx' | 'psp' | 'psvita' | 'switch' | 'steamdeck'

interface Spec {
  url: string
  /** The model's width, and its feet's height (the floor), in its own units (glTF: y up, the screen facing +z). */
  width: number
  bottom: number
  /** The screen's middle, size and front. */
  screen: { x: number; y: number; w: number; h: number; z: number }
  /** 'plane': the picture on a flat plane over the screen, letterboxed (a flat panel). 'surface': on the screen's
   *  own (curved) glass, filling it (a CRT, 4:3 as its games are). 'quad': inside the screen's own (tilted) four
   *  corners, at the picture's proportions (a wide screen showing a 4:3 or upright game). */
  picture: 'plane' | 'surface' | 'quad'
  /** Its body's brightness under the stage's light (1: as modelled). */
  tone?: number
  /** The screen's material, where it isn't 'Screen' or 'CRT Screen'. */
  screenMaterial?: string
  /** Materials left out (a glass pane over the screen: ours is drawn instead). */
  hide?: string[]
  /** Meshes left out, by name (a pane sharing its material with what's kept). */
  hideMeshes?: string[]
  /** The room's reflection on particular materials (by name), in place of the usual: a glossy black seen at a low
   *  angle mirrors the bright room and reads grey. */
  reflect?: Record<string, number>
  /** Where its middle stands, in its own units, when that isn't the origin: [x, z], moved there. */
  origin?: [number, number]
  /** A model lying on its back (a handheld): stood up by this turn about x; then its width, feet and middle are
   *  measured (width and bottom above are ignored). */
  standUp?: number
  /** The glass's reflection of the room, added over the picture (3 if not said). */
  gloss?: number
  /** The screen's buried under other parts (a handheld modelled with its LCD under a white frame): the picture's
   *  drawn on a plane over its rectangle at this height instead (in the model's space, the model on its back). */
  overlay?: number
  /** Two screens (a DS): every screenMaterial mesh shows the clip, their UVs (one atlas tile, the top screen
   *  over the bottom) splitting it: a tall clip top and bottom, a wide one left and right, a one-screen clip on
   *  the top screen alone. */
  dual?: boolean
  /** The screen's UVs are off in another tile of an atlas: fitted to 0..1 by their own bounds. */
  fitUv?: boolean
  /** The screen, by its mesh's name (screenMaterial's then unused): a 3DS's top screen, a Lynx's (its material
   *  every part's). Without overlay its picture's laid flat in the mesh's own space, just over it (its UVs pruned;
   *  its tilt the mesh's own). */
  screenMesh?: string
  /** The other screens' still image, by mesh (the backdrop's own, laid as it lays it: across the mesh's two
   *  longest sides, cropped to the screen's shape; background/product/scene.ts showScreen). */
  stills?: Record<string, { image: string; swapAxes?: boolean; flipX?: boolean; flipY?: boolean }>
  /** A screen painted into the model's texture (no mesh of its own): the clip's laid on a plane at this rectangle,
   *  facing up (the model on its back, its top towards -z), in the model's space. */
  screenRect?: { x: number; z: number; w: number; h: number; y: number }
  /** Mends a material (its clone) the export got wrong, as the backdrops' own fix for the same model. */
  fix?: (material: THREE.MeshStandardMaterial) => void
  /** Materials' colours (by name), in place of the model's: a shell modelled pure white that should be beige. */
  tint?: Record<string, number>
  /**
   * An arcade cabinet's marquee (Henry 2026-12-13): the lit sign over its screen, where the game's own goes, laid
   * just in front of the model's panel (its middle, size, lean back about x, and how far its ends curve back).
   */
  marquee?: { x: number; y: number; z: number; w: number; h: number; tilt: number; bow?: number }
}

const SPECS: Record<TvKind, Spec> = {
  flat: {
    url: 'private/tv-flat.vtm',
    width: 1.227,
    bottom: -0.386,
    screen: { x: 0, y: (-0.3276 + 0.3467) / 2, w: 1.2118, h: 0.6743, z: 0.0247 },
    picture: 'plane',
    // As the CRTs: toned down to sit in the stage's light (Henry).
    tone: 0.5
  },
  crt80: {
    url: 'private/tv-crt80.vtm',
    width: 1,
    bottom: 0,
    screen: { x: -0.0033, y: 0.6873, w: 0.6892, h: 0.5132, z: 0.595 },
    picture: 'surface',
    // Its cream plastic glared under the stage's key light (Henry).
    tone: 0.5
  },
  crt90: {
    url: 'private/tv-crt90.vtm',
    width: 0.3474,
    bottom: 0,
    screen: { x: 0, y: 0.1945, w: 0.272, h: 0.2042, z: 0.2096 },
    picture: 'surface',
    // As the Hitachi: too bright under the stage's key light (Henry).
    tone: 0.5
  },
  cabinet: {
    // The arcade boards' clips on the Arcade tab's own cabinet (Henry): the Taito Egret 29 (background/products.ts),
    // its screen mapped edge to edge by the model; it stands off the origin as exported.
    url: 'private/arcade.vtm',
    width: 0.097,
    bottom: -0.0136,
    screen: { x: 0, y: 0.114, w: 0.068, h: 0.049, z: 0.02 },
    picture: 'surface',
    screenMaterial: 'Egret29_Screen.001',
    hide: ['Egret29_Glass.001'],
    origin: [0.8512, 3.2802],
    tone: 0.7,
    // The header's front panel (printed EGRET 29), leaning forward over the player, its ends curving back.
    marquee: { x: 0.85145, y: 0.1987, z: 3.2831, w: 0.066, h: 0.0096, tilt: 0.606, bow: 0.0024 }
  },
  upright: {
    // MAME's older games (before 1990) on a classic upright (Henry): generic-arcade.blend, its Mortal Kombat art taken
    // off, the controls' colours kept. Its screen's a wide, tilted quad.
    url: 'private/arcade-upright.vtm',
    width: 0.1116,
    bottom: -0.004,
    screen: { x: 0.0062, y: 0.148, w: 0.086, h: 0.05, z: 0.01 },
    picture: 'quad',
    // The pane over its screen fogged the picture.
    hide: ['Glass'],
    // The control panel: shiny black plastic (Henry), not a grey mirror of the room.
    reflect: { 'Game Board.001': 0.12 },
    origin: [0.0057, 0.0116],
    tone: 0.85,
    // Its header's front (Plane062), leaning back.
    marquee: { x: 0.0062, y: 0.1934, z: 0.024, w: 0.102, h: 0.0172, tilt: -0.273 }
  },
  gameboy: {
    // The handhelds show their own screen, not a TV (Henry): the backdrops' Game Boy (background/products.ts),
    // modelled lying on its back; stood up.
    url: 'private/gameboy.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'Material.004',
    hide: ['sccreen 001'],
    // Its cover glass, over the whole bezel.
    hideMeshes: ['Cube008_1'],
    // Standing straight up on the floor (Henry).
    standUp: Math.PI / 2,
    // Its LCD lies under a white part (the frame's top): the picture's laid over it, just above the face (0.0297).
    overlay: 0.0299,
    // Modelled pure white: the DMG's warm grey-beige (Henry).
    tint: { body: 0xb8b3a4 },
    tone: 0.8
  },
  gameboycolor: {
    // The backdrops' Game Boy Color (background/products.ts), on its back like the Game Boy's: stood up. Its
    // screen's a flat plate (at 0.0386) whose UVs the asset build pruned: the picture's laid just over it.
    url: 'private/gameboycolor.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'M_Screen',
    standUp: Math.PI / 2,
    overlay: 0.0388,
    tone: 0.8
  },
  gamegear: {
    // The backdrops' Game Gear (background/products.ts), on its back: stood up. Its LCD's a bare panel (GG_LCD,
    // no UVs, at 0.018): the clip's laid just over it.
    url: 'private/gamegear.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'GG_LCD',
    standUp: Math.PI / 2,
    overlay: 0.0183,
    // Darker black plastic (Henry), as the DS's.
    tone: 0.5
  },
  psp: {
    // The backdrops' PSP (background/products.ts), on its back: stood up. Its screen's a quad whose UVs are part of
    // its texture (v 0.44..1): fitted to 0..1.
    url: 'private/psp.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'Screen',
    standUp: Math.PI / 2,
    fitUv: true,
    gloss: 1,
    // Its fingerprint roughness maps read as blotches (as the backdrop mends them).
    fix: (material) => {
      if (material.name !== 'Body') return
      material.roughnessMap = null
      material.roughness = 0.3
    }
  },
  switch: {
    // The backdrops' Switch (background/products.ts), Joy-Cons on, on its back: stood up. Its display mesh lost its
    // UVs, so the clip's laid over it (ns_main_body_3's bounds, 0.137 x 0.081: 16:9).
    url: 'private/switch.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: '-',
    screenRect: { x: 0.8595, z: 3.1995, w: 0.137, h: 0.081, y: 0.0572 },
    standUp: Math.PI / 2,
    fix: (material) => {
      if (material.name.startsWith('ns_alpha_')) material.normalMap = null
    }
  },
  steamdeck: {
    // Steam's games on a Steam Deck (Henry 2026-12-13): the Deck itself, as the Switch on its tab, not the TV and
    // Steam Machine. The backdrops' Deck (background/products.ts), on its back: stood up. Its screen (M_Screen) lost
    // its UVs in the asset build: the clip's laid over its rectangle (0.210 x 0.131, 16:10), just above it.
    url: 'private/steamdeck.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    // Matching none: the rectangle's the screen, as the Switch's.
    screenMaterial: '-',
    screenRect: { x: 0.8602, z: 3.1179, w: 0.2102, h: 0.1305, y: -0.0398 },
    standUp: Math.PI / 2
  },
  psvita: {
    // The backdrops' Vita (background/products.ts), on its back: stood up. One textured mesh, its screen painted
    // in: the clip's laid over where it is, the real one's 110 x 63 mm centred on its 182 x 83.5 mm face (the
    // model's 3.196 x 1.463 across x and z), just above the face (y 0.192, the sticks standing over it).
    url: 'private/psvita.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenRect: { x: 0.017, z: -0.8, w: 1.93, h: 1.17, y: 0.194 },
    standUp: Math.PI / 2
  },
  lynx: {
    // The backdrops' Lynx (background/products.ts), on its back: stood up. One material for every part: its screen
    // is the Screen_geo mesh, its UVs the shared atlas's: the clip's laid just over it (its face at 0.004).
    url: 'private/lynx.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMesh: 'Screen_geo_AtariLynx_mat_0',
    standUp: Math.PI / 2,
    overlay: 0.0045
  },
  n3ds: {
    // The backdrops' 3DS (background/products.ts), open on its base. Its clips are the top screen's alone (400x240):
    // that screen shows it, the bottom one stays dark.
    url: 'private/3ds.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'Screen',
    screenMesh: 'Cube001_1',
    // Its bottom screen: the backdrop's touch-screen image (Henry), as the backdrop maps it (products.ts).
    stills: { Cube_2: { image: 'private/screen-3ds-bottom.jpg', swapAxes: true, flipX: true } },
    standUp: 0,
    // As dark as the DS's (Henry asked that one darker).
    tone: 0.5
  },
  nds: {
    // The backdrops' DS Lite (background/products.ts), open on its base; its clip across both screens.
    url: 'private/nds.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'Screen.002',
    standUp: 0,
    dual: true,
    // Darker (Henry): colours and the room's reflection, which greyed the black, both down.
    tone: 0.5,
    // Its black plastics came out white (Blender node groups): as the backdrop mends them (products.ts).
    fix: (material) => {
      if (/^(Black (Rough|Shiny) Plastic TEXTURE|Dark Grey Plastic)/.test(material.name)) material.color.setScalar(material.name.startsWith('Dark') ? 0.06 : 0.02)
      if (material.name.startsWith('Glittery Plastic')) {
        material.color.setRGB(0.01, 0.01, 0.05)
        material.metalness = 0.3
        material.roughness = 0.25
      }
    }
  },
  gba: {
    // The backdrops' Game Boy Advance SP (background/products.ts), already open on its base: no standing up
    // (standUp 0, so it's still measured). Its screen's UVs sit in the atlas's fourth tile (u 3..4): fitted to 0..1.
    url: 'private/gba.vtm',
    width: 0,
    bottom: 0,
    screen: { x: 0, y: 0, w: 0, h: 0, z: 0 },
    picture: 'surface',
    screenMaterial: 'Screen',
    standUp: 0,
    fitUv: true,
    gloss: 1,
    tone: 0.8
  }
}

/** Which TV a system's clip plays on (none: no TV scene; the handhelds keep their board). */
const ERA: Record<string, TvKind> = {
  // The 80s.
  nes: 'crt80', mastersystem: 'crt80', atari2600: 'crt80', atari5200: 'crt80', atari7800: 'crt80', tg16: 'crt80',
  // The CD add-on with the console it plugged into (Henry's TG16 tab holds both).
  tgcd: 'crt80',
  genesis: 'crt80', megadrive: 'crt80', megadrivejp: 'crt80',
  // The 90s.
  snes: 'crt90', neogeo: 'crt90', segacd: 'crt90', neogeocd: 'crt90', pcfx: 'crt90', sega32x: 'crt90', jaguar: 'crt90', atarijaguar: 'crt90',
  saturn: 'crt90', psx: 'crt90', n64: 'crt90', dreamcast: 'crt90',
  // The Arcade tab's games (each carries its board; MAME's are 'arcade'): on the arcade cabinet (Henry).
  arcade: 'cabinet', cps: 'cabinet', model2: 'cabinet', model3: 'cabinet', naomi: 'cabinet', naomi2: 'cabinet',
  atomiswave: 'cabinet',
  // The 2000s on.
  ps2: 'flat', gamecube: 'flat', xbox: 'flat', wii: 'flat', ps3: 'flat', ps4: 'flat', ps5: 'flat', xbox360: 'flat',
  xboxone: 'flat', wiiu: 'flat', steam: 'flat',
  // The handhelds: themselves.
  gb: 'gameboy',
  gbc: 'gameboycolor',
  gba: 'gba',
  nds: 'nds',
  n3ds: 'n3ds',
  gamegear: 'gamegear',
  lynx: 'lynx',
  psp: 'psp',
  psvita: 'psvita',
  // A handheld too (Henry 2026-12-12), not on the flat TV.
  switch: 'switch'
}

/** A system's TV; MAME's ('arcade') by its year: before 1990 (or unknown), the upright; after, the Egret. */
export function tvFor(platform: string, year?: number): TvKind | null {
  if (platform === 'arcade') return year && year >= 1990 ? 'cabinet' : 'upright'
  // On a Steam Deck, Steam's games play on the Deck (Henry 2026-12-13: only there; elsewhere the TV and Machine).
  if (platform === 'steam' && typeof window !== 'undefined' && window.steamtv?.isSteamDeck) return 'steamdeck'
  return ERA[platform] ?? null
}

export interface TvSet {
  kind: TvKind
  object: THREE.Group
  /** What the picture's drawn on: a plane over the screen, or the screen itself. */
  picture: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  /** Sized to a picture's proportions (a plane only; a CRT's fills its glass). */
  fit: (aspect: number) => void
  width: number
  bottom: number
  /** An arcade cabinet's lit sign: its map is the game's marquee (marquee.ts), its proportions `marqueeAspect`. */
  marquee: THREE.MeshBasicMaterial | null
  marqueeAspect: number
  /** What to dispose with it (its own materials and the plane; the model's geometry is shared). */
  dispose: () => void
}

/** A CRT's glare, in the picture's UVs (v up): a soft bright spot high on the left, a faint diagonal sweep. */
function glareTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const spot = ctx.createRadialGradient(size * 0.24, size * 0.2, 0, size * 0.24, size * 0.2, size * 0.42)
  spot.addColorStop(0, 'rgba(255,255,255,0.32)')
  spot.addColorStop(0.35, 'rgba(255,255,255,0.1)')
  spot.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, size, size)
  const sweep = ctx.createLinearGradient(0, 0, size, size)
  sweep.addColorStop(0.28, 'rgba(255,255,255,0)')
  sweep.addColorStop(0.38, 'rgba(255,255,255,0.07)')
  sweep.addColorStop(0.46, 'rgba(255,255,255,0)')
  ctx.fillStyle = sweep
  ctx.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const templates = new Map<TvKind, Promise<THREE.Group | null>>()

/** A TV model, loaded once (null if it isn't in this build). */
export function loadTv(kind: TvKind): Promise<THREE.Group | null> {
  if (!templates.has(kind))
    templates.set(
      kind,
      (async () => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await loadModel(SPECS[kind].url), '')).scene)().catch(
        (err) => {
          console.warn(`tv model ${kind}:`, err)
          return null
        }
      )
    )
  return templates.get(kind)!
}

/** A TV to put in a scene: the model, the room's reflections on it, and its picture. */
export function makeTv(kind: TvKind, model: THREE.Group, envMap: THREE.Texture | null): TvSet {
  const spec = SPECS[kind]
  const object = new THREE.Group()
  const tv = model.clone(true)
  const own: THREE.Material[] = []
  const ownGeometry: THREE.BufferGeometry[] = []
  const ownTextures: THREE.Texture[] = []
  let surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null
  let quadScreen: THREE.Mesh | null = null
  const overlays: THREE.Mesh[] = []
  // A DS's screens: each's own copy of its geometry, its UVs as the clip's (x across, y up; the top screen y 0.5..1).
  const screens: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; raw: Float32Array; top: boolean }[] = []
  // The picture the stage sets is a stand-in (never drawn): its texture is the board's, cropped to a DS clip's top
  // half; the screens draw an uncropped copy of it (a clone shares the video or image).
  const dualMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 })
  const screenMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 })
  let dualSource: THREE.Texture | null = null
  tv.updateMatrixWorld(true)
  tv.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.MeshStandardMaterial
    if (spec.hide?.includes(material.name) || spec.hideMeshes?.includes(mesh.name)) {
      mesh.visible = false
      return
    }
    // A screen: by its mesh's name when it's given (with any stills' meshes), else by its material's.
    const isScreen = spec.screenMesh
      ? mesh.name === spec.screenMesh || !!spec.stills?.[mesh.name]
      : spec.screenMaterial
        ? material.name === spec.screenMaterial
        : /^(Screen|CRT Screen)$/.test(material.name)
    if (isScreen) {
      if (spec.overlay !== undefined) {
        const box = new THREE.Box3().setFromObject(mesh)
        const geometry = new THREE.PlaneGeometry(box.max.x - box.min.x, box.max.z - box.min.z)
        ownGeometry.push(geometry)
        const basic = new THREE.MeshBasicMaterial({ color: 0x000000 })
        own.push(basic)
        const over = new THREE.Mesh(geometry, basic)
        // Facing up (the model on its back), its top towards -z, the device's top.
        over.rotation.x = -Math.PI / 2
        over.position.set((box.min.x + box.max.x) / 2, spec.overlay, (box.min.z + box.max.z) / 2)
        overlays.push(over)
        surface = over
        return
      }
      if (spec.screenMesh) {
        const still = spec.stills?.[mesh.name]
        if (mesh.name !== spec.screenMesh && still) {
          const geometry = mesh.geometry.clone()
          geometry.computeBoundingBox()
          const box = geometry.boundingBox!
          const size = box.getSize(new THREE.Vector3())
          const [long, second] = ([0, 1, 2] as const).slice().sort((a, b) => size.getComponent(b) - size.getComponent(a))
          const [u, v] = still.swapAxes ? [second, long] : [long, second]
          const position = geometry.getAttribute('position')
          const uv = new Float32Array(position.count * 2)
          for (let i = 0; i < position.count; i++) {
            const x = (position.getComponent(i, u) - box.min.getComponent(u)) / size.getComponent(u)
            const y = (position.getComponent(i, v) - box.min.getComponent(v)) / size.getComponent(v)
            uv[i * 2] = still.flipX ? 1 - x : x
            uv[i * 2 + 1] = still.flipY ? 1 - y : y
          }
          geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
          mesh.geometry = geometry
          ownGeometry.push(geometry)
          // Lit a little less than full, as a screen's light; black until its image is in.
          const basic = new THREE.MeshBasicMaterial({ color: 0x000000 })
          own.push(basic)
          mesh.material = basic
          void new THREE.TextureLoader().loadAsync(still.image).then((map) => {
            map.colorSpace = THREE.SRGBColorSpace
            map.anisotropy = 4
            // Cropped to the screen's shape, centred (as the backdrop's).
            const screenAspect = size.getComponent(u) / size.getComponent(v)
            const imageAspect = map.image.width / map.image.height
            if (imageAspect > screenAspect) {
              map.repeat.set(screenAspect / imageAspect, 1)
              map.offset.set((1 - map.repeat.x) / 2, 0)
            } else {
              map.repeat.set(1, imageAspect / screenAspect)
              map.offset.set(0, (1 - map.repeat.y) / 2)
            }
            ownTextures.push(map)
            basic.map = map
            basic.color.setScalar(0.85)
            basic.needsUpdate = true
          })
          return
        }
        mesh.geometry.computeBoundingBox()
        const box = mesh.geometry.boundingBox!
        const geometry = new THREE.PlaneGeometry(box.max.x - box.min.x, box.max.z - box.min.z)
        ownGeometry.push(geometry)
        const basic = new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
        own.push(basic)
        const over = new THREE.Mesh(geometry, basic)
        // Facing the mesh's -y (its front, the viewer's side), the picture's top towards its -z, unmirrored.
        over.rotation.set(Math.PI / 2, 0, Math.PI)
        over.position.set((box.min.x + box.max.x) / 2, box.min.y - (box.max.x - box.min.x) * 0.002, (box.min.z + box.max.z) / 2)
        mesh.add(over)
        surface = over
        return
      }
      if (spec.dual) {
        const geometry = mesh.geometry.clone()
        const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
        let u0 = Infinity
        for (let i = 0; i < uv.count; i++) u0 = Math.min(u0, uv.getX(i))
        const tile = Math.floor(u0 + 1e-3)
        const raw = new Float32Array(uv.count * 2)
        let up = 0
        for (let i = 0; i < uv.count; i++) {
          raw[i * 2] = uv.getX(i) - tile
          raw[i * 2 + 1] = 1 - uv.getY(i)
          up += raw[i * 2 + 1]
        }
        geometry.setAttribute('uv', new THREE.BufferAttribute(raw.slice(), 2))
        mesh.geometry = geometry
        mesh.material = screenMaterial
        ownGeometry.push(geometry)
        screens.push({ mesh, geometry, raw, top: up / uv.count > 0.5 })
        return
      }
      if (spec.picture === 'surface') {
        const basic = new THREE.MeshBasicMaterial({ color: 0x000000 })
        mesh.material = basic
        // Its UVs are glTF's (v down); a clip's texture is the other way up (flipY): flipped on a copy.
        const geometry = mesh.geometry.clone()
        const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
        const flipped = new Float32Array(uv.count * 2)
        let [u0, v0, u1, v1] = [0, 0, 1, 1]
        if (spec.fitUv) {
          ;[u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity]
          for (let i = 0; i < uv.count; i++) {
            u0 = Math.min(u0, uv.getX(i))
            u1 = Math.max(u1, uv.getX(i))
            v0 = Math.min(v0, uv.getY(i))
            v1 = Math.max(v1, uv.getY(i))
          }
        }
        for (let i = 0; i < uv.count; i++) {
          flipped[i * 2] = (uv.getX(i) - u0) / (u1 - u0 || 1)
          flipped[i * 2 + 1] = 1 - (uv.getY(i) - v0) / (v1 - v0 || 1)
        }
        geometry.setAttribute('uv', new THREE.BufferAttribute(flipped, 2))
        mesh.geometry = geometry
        ownGeometry.push(geometry)
        // The glass's gloss over the picture (Henry): the room's reflection and the key light's highlight, added on
        // (black otherwise), so the picture shows through as it is; offset so it never fights the picture's depth.
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0x000000,
          roughness: 0.06,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          envMap,
          envMapIntensity: spec.gloss ?? 3,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
        const gloss = new THREE.Mesh(geometry, glass)
        gloss.renderOrder = 1
        mesh.add(gloss)
        own.push(glass)
        // And the glare a curved tube's glass always has: a soft highlight high on the left, a faint sweep across.
        const glareMap = glareTexture()
        const glareMaterial = new THREE.MeshBasicMaterial({
          map: glareMap,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4
        })
        const glare = new THREE.Mesh(geometry, glareMaterial)
        glare.renderOrder = 2
        mesh.add(glare)
        own.push(glareMaterial)
        ownTextures.push(glareMap)
        surface = mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
        own.push(basic)
      } else {
        mesh.material = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, metalness: 0, envMap, envMapIntensity: 0.4 })
        own.push(mesh.material)
        if (spec.picture === 'quad') quadScreen = mesh
      }
    } else if (material.isMeshStandardMaterial && (envMap || spec.tone || spec.tint || spec.fix)) {
      const lit = material.clone()
      lit.envMap = envMap
      lit.envMapIntensity = spec.reflect?.[material.name] ?? 0.5 * (spec.tone ?? 1)
      const tint = spec.tint?.[material.name]
      if (tint !== undefined) lit.color.set(tint)
      spec.fix?.(lit)
      if (spec.tone) lit.color.multiplyScalar(spec.tone)
      mesh.material = lit
      own.push(lit)
    }
  })
  if (spec.screenRect) {
    const r = spec.screenRect
    const geometry = new THREE.PlaneGeometry(r.w, r.h)
    ownGeometry.push(geometry)
    const basic = new THREE.MeshBasicMaterial({ color: 0x000000 })
    own.push(basic)
    const over = new THREE.Mesh(geometry, basic)
    over.rotation.x = -Math.PI / 2
    over.position.set(r.x, r.y, r.z)
    overlays.push(over)
    surface = over
  }
  for (const over of overlays) tv.add(over)
  let marquee: THREE.MeshBasicMaterial | null = null
  if (spec.marquee) {
    const m = spec.marquee
    const geometry = new THREE.PlaneGeometry(m.w, m.h, 16, 1)
    if (m.bow) {
      const p = geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setZ(i, -m.bow * (p.getX(i) / (m.w / 2)) ** 2)
      geometry.computeVertexNormals()
    }
    ownGeometry.push(geometry)
    marquee = new THREE.MeshBasicMaterial({ color: 0x000000 })
    own.push(marquee)
    const sign = new THREE.Mesh(geometry, marquee)
    sign.position.set(m.x, m.y, m.z)
    sign.rotation.x = m.tilt
    tv.add(sign)
  }
  if (spec.origin) tv.position.set(-spec.origin[0], 0, -spec.origin[1])
  object.add(tv)
  let width = spec.width
  let bottom = spec.bottom
  if (spec.standUp !== undefined) {
    tv.rotation.x = spec.standUp
    tv.updateMatrixWorld(true)
    const bounds = new THREE.Box3().setFromObject(tv)
    const middle = bounds.getCenter(new THREE.Vector3())
    tv.position.x -= middle.x
    tv.position.z -= middle.z
    width = bounds.max.x - bounds.min.x
    bottom = bounds.min.y
  }
  const s = spec.screen
  let picture = surface as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null
  let plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null
  // A quad: the picture's four corners found inside the screen's (bilinear), so it lies on the tilted glass.
  let fitQuad: ((aspect: number) => void) | null = null
  if (screens.length) {
    own.push(dualMaterial, screenMaterial)
    const standIn = new THREE.BufferGeometry()
    ownGeometry.push(standIn)
    picture = new THREE.Mesh(standIn, dualMaterial)
  }
  if (!picture && quadScreen) {
    const screenMesh = quadScreen as THREE.Mesh
    const pos = screenMesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const points: THREE.Vector3[] = []
    for (let i = 0; i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i))
    const mid = points.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(points.length)
    const corner = (right: boolean, top: boolean): THREE.Vector3 =>
      points.find((p) => p.x > mid.x === right && p.y > mid.y === top) ?? mid.clone()
    const [tl, tr, bl, br] = [corner(false, true), corner(true, true), corner(false, false), corner(true, false)]
    const geometry = new THREE.PlaneGeometry(1, 1)
    ownGeometry.push(geometry)
    const material = new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    own.push(material)
    const quad = new THREE.Mesh(geometry, material)
    screenMesh.add(quad)
    picture = quad
    const at = (u: number, v: number): THREE.Vector3 =>
      new THREE.Vector3().lerpVectors(bl, br, u).lerp(new THREE.Vector3().lerpVectors(tl, tr, u), v)
    const across = tl.distanceTo(tr)
    const up = bl.distanceTo(tl)
    fitQuad = (aspect) => {
      const screen = across / up
      const w = aspect >= screen ? 1 : aspect / screen
      const h = aspect >= screen ? screen / aspect : 1
      const [u0, u1, v0, v1] = [(1 - w) / 2, (1 + w) / 2, (1 - h) / 2, (1 + h) / 2]
      // PlaneGeometry's order: top left, top right, bottom left, bottom right.
      const p = geometry.getAttribute('position') as THREE.BufferAttribute
      ;[at(u0, v1), at(u1, v1), at(u0, v0), at(u1, v0)].forEach((c, i) => p.setXYZ(i, c.x, c.y, c.z))
      p.needsUpdate = true
      geometry.computeBoundingSphere()
    }
  }
  if (!picture) {
    plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000 }))
    plane.position.set(s.x, s.y, s.z + 0.002)
    object.add(plane)
    picture = plane
  }
  const fit = (aspect: number): void => {
    if (screens.length) {
      // Where each screen's part of the clip is, then through the texture's own crop (a DS clip's board shows
      // only its top half, by repeat and offset): uv = (where - offset) / repeat.
      if (dualMaterial.map !== dualSource) {
        dualSource = dualMaterial.map
        screenMaterial.map?.dispose()
        const copy = dualSource ? dualSource.clone() : null
        if (copy) {
          copy.repeat.set(1, 1)
          copy.offset.set(0, 0)
        }
        screenMaterial.map = copy
        screenMaterial.color.set(copy ? 0xffffff : 0x000000)
        screenMaterial.needsUpdate = true
      }
      const [rx, ry, ox, oy] = [1, 1, 0, 0]
      const layout = aspect < 1 ? 'stacked' : aspect >= 1.45 ? 'side' : 'one'
      for (const { mesh, geometry, raw, top } of screens) {
        mesh.visible = layout !== 'one' || top
        const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
        for (let i = 0; i < uv.count; i++) {
          // Within its own screen, 0..1, y up (the bottom screen's tile is upside down to the top's, as the
          // backdrop's flipY for it says).
          const x = raw[i * 2]
          const inY = top ? (raw[i * 2 + 1] - 0.5) * 2 : 1 - raw[i * 2 + 1] * 2
          const [u, v] =
            layout === 'side' ? [(top ? 0 : 0.5) + x * 0.5, inY] : layout === 'one' ? [x, inY] : [x, top ? 0.5 + inY * 0.5 : inY * 0.5]
          uv.setXY(i, (u - ox) / rx, (v - oy) / ry)
        }
        uv.needsUpdate = true
      }
      return
    }
    if (fitQuad) return fitQuad(aspect)
    if (!plane) return
    // Letterboxed or pillarboxed inside the screen, as a TV shows a picture not its own shape.
    const screen = s.w / s.h
    plane.scale.set(aspect >= screen ? s.w : s.h * aspect, aspect >= screen ? s.w / aspect : s.h, 1)
  }
  fit(16 / 9)
  const dispose = (): void => {
    for (const m of own) m.dispose()
    for (const g of ownGeometry) g.dispose()
    for (const t of ownTextures) t.dispose()
    screenMaterial.map?.dispose()
    marquee?.map?.dispose()
    if (plane) {
      plane.geometry.dispose()
      plane.material.dispose()
    }
  }
  return { kind, object, picture, fit, width, bottom, marquee, marqueeAspect: spec.marquee ? spec.marquee.w / spec.marquee.h : 1, dispose }
}
