import type { MeshStandardMaterial } from 'three'

// Consoles with their own backdrop on their tab: the console itself in neon, the camera
// swinging round it like a product shot (product/scene.ts). The models aren't in the public
// repo: scripts/private-assets.mjs copies them in when they're there, and without one the
// tab shows the usual backdrop.

export interface Product {
  /** The model (glTF binary, encrypted as .vtm by scripts/private-assets.mjs), exported from Blender with the console lying as it should on the floor. */
  model: string
  /** How much nearer the camera comes than for the PS3 (1): a thin console looks smaller at the same width, its front edge further off. */
  zoom?: number
  /** How far above the console the camera looks down at the front of its swing (degrees; default 30): lower shows more of its face. */
  elevation?: number
  /** Moves it this much of the screen's width to the right (negative: left), keeping its perspective. */
  shiftRight?: number
  /** Moves it this much of the screen's height further down (negative: up), keeping its perspective. */
  shiftDown?: number
  /** How bright its white lights are, against the PS3's first look (1). */
  white?: number
  /** Overall brightness, all lights included (1): for a light-coloured console that outshines the black ones. */
  exposure?: number
  /** False to leave out the glow round its brightest light (on by default at High and Medium quality). */
  bloom?: boolean
  /** A handheld's screen showing its home screen (an image laid flat across the model's screen, lit); a DS's two, a list. */
  screen?: Screen | Screen[]
  /**
   * The left bar's turning view (spin.ts), for a console that comes out small in it (a tall,
   * thin arcade cabinet): the camera this many degrees above it (default 18), the room left
   * round it (default 1.1), and `tall` to draw it over the empty space above and below its slot.
   */
  spin?: { elevation?: number; margin?: number; tall?: boolean; face?: number }
  /** A handheld: in the left bar's turning view (spin.ts), stood up this many degrees so its screen faces the camera, not the ceiling. */
  spinTilt?: number
  /** Fixes for what glTF couldn't carry over from Blender, by material. */
  fix?: (material: MeshStandardMaterial) => void
}

/**
 * What goes on a handheld's screen. The image (from scripts/private-assets.mjs: they're the
 * makers' own home screens, so not in the repo) covers the parts with `material` (in the node
 * named `node`, if given), mapped flat across their widest two directions and cropped to fit;
 * `flipX`/`flipY` turn it the right way round where the model's axes run the other way. With
 * `modelUv`, the model's own mapping is kept instead (a curved CRT whose screen is mapped
 * properly; its image then fills it, made to the screen's shape).
 */
export interface Screen {
  image: string
  material: string
  node?: string
  flipX?: boolean
  flipY?: boolean
  /** Across the screen is its second-longest side, not its longest (a near-square screen mapped the wrong way round). */
  swapAxes?: boolean
  modelUv?: boolean
}

// The Steam Machine's LED bar, cycling slowly through the hues (Henry 2026-12-12): set as each frame's drawn, so it
// runs wherever the model is (the spinner, the TV scene) with no loop of its own.
const LED_CYCLE_SECONDS = 12
function cyclingLed(material: MeshStandardMaterial): void {
  material.color.setScalar(0)
  material.emissiveIntensity = 3
  material.onBeforeRender = () => {
    material.emissive.setHSL(((performance.now() / 1000) % LED_CYCLE_SECONDS) / LED_CYCLE_SECONDS, 1, 0.5)
  }
}

/**
 * Henry's Steam Machine (steammachine.blend), its faceplate woodgrain (his wood.png, laid across at export) for
 * pistonTV's own. For Steam on a desktop, the Steam Deck on a Deck.
 */
const STEAM_DECK: Product = {
  model: 'private/steamdeck.vtm',
  // A Steam Deck: long and thin, so it looks small at the others' distance, and flat, so it sits high.
  zoom: 1.1,
  shiftDown: 0.05,
  spinTilt: 45,
  screen: { image: 'private/screen-steamdeck.jpg', material: 'M_Screen', flipX: true }
}

export const STEAM_MACHINE: Product = {
  model: 'private/steam-machine.vtm',
  fix: (material) => {
    // Its black plastics were procedural (noise into colour ramps), which glTF can't carry: it exported them white.
    if (/^(bodyplastic|backplastic|valveplastic)/.test(material.name)) {
      material.color.setScalar(0.018)
      material.roughness = 0.5
      material.metalness = 0
    }
    if (material.name === 'led bar') cyclingLed(material)
  }
}

const GENESIS: Product = {
  model: 'private/genesis.vtm',
  zoom: 0.85,
  // The shell's fine plastic grain was scaled down in Blender, which glTF drops: at full size it reads as dents.
  fix: (material) => {
    if (material.name === 'Shell.001') material.normalMap = null
  }
}

export const PRODUCTS: Partial<Record<string, Product>> = {
  apps: {
    // The Sony PVM the 90s consoles play on (Henry, 2026-12-13: the website's retro CRT had vaporTV's logo on it),
    // pistonTV's logo on its screen (private/screen-apps-pistontv.jpg, from its full-colour logo). Its curved
    // glass is mapped for a picture, so the image fills it.
    model: 'private/tv-crt90.vtm',
    bloom: false,
    screen: { image: 'private/screen-apps-pistontv.jpg', material: 'CRT Screen', modelUv: true }
  },
  // The Video tab's bar turns a pile of VHS tapes.
  media: {
    // A pile of VHS tapes: it sits low, so in closer and lifted a little. Bloom blurs the sleeves' bright art.
    model: 'private/apps.vtm',
    zoom: 1.12,
    shiftDown: -0.04,
    bloom: false
  },
  // The Music tab (to come): Henry's vinyl turntable, its record on the platter. Not tuned yet:
  // two mirror-bright white metals (Material.004, .011) may need darkening for the floor's reflection.
  music: {
    model: 'private/music.vtm',
    // The dust cover (Material.018) is clear plastic in Blender, but came out solid and hid the
    // record: smoked and see-through.
    fix: (material) => {
      if (material.name === 'Material.018') {
        material.transparent = true
        material.opacity = 0.18
        material.depthWrite = false
        material.color.setRGB(0.55, 0.6, 0.6)
      }
    }
  },
  // On a Steam Deck, the Deck; anywhere else, the Steam Machine (Henry 2026-12-12).
  steam: typeof window !== 'undefined' && window.steamtv?.isSteamDeck ? STEAM_DECK : STEAM_MACHINE,
  ps3: {
    model: 'private/ps3-slim.vtm',
    white: 0.9,
    // The PS logo's colour ran through a ColorRamp.
    fix: (material) => {
      if (material.name === 'ps_icon') material.color.setScalar(0.8)
    }
  },
  psvita: {
    // One textured mesh (its screen is in the texture), exported lying on its back like the PSP.
    model: 'private/psvita.vtm',
    spinTilt: 45
  },
  ps4: {
    // The launch PS4, simplified at export from a 1.7M-triangle body (glb-simplify.mjs, error 0.0005).
    model: 'private/ps4.vtm',
    // The lid's piano-black third mixes a tiled logo image over near-black in Blender; glTF kept only the
    // image, so it came out white. Plain gloss black instead (the material's name has a trailing space).
    fix: (material) => {
      if (material.name.trim() !== 'glossy plastic') return
      material.map = null
      material.color.setScalar(0.01)
      material.roughness = 0.08
    }
  },
  switch: {
    model: 'private/switch.vtm',
    zoom: 1.25,
    white: 0.6,
    spinTilt: 45,
    // The display's material is on the Joy-Cons too (their rail strips); only the console's own.
    screen: { image: 'private/screen-switch.jpg', material: 'ns_display', node: 'ns_main_body', flipY: true },
    // The button labels' bump came out as a normal map, which shades them wrong.
    fix: (material) => {
      if (material.name.startsWith('ns_alpha_')) material.normalMap = null
    }
  },
  wiiu: {
    model: 'private/wiiu.vtm',
    zoom: 0.88,
    elevation: 15,
    shiftRight: 0.05,
    // Its top panel's normal map is a coarse pattern its mirror finish turns into blocks.
    fix: (material) => {
      if (material.name === 'Material.015' || material.name === 'Material.002') material.normalMap = null
    }
  },
  wii: {
    model: 'private/wii.vtm',
    zoom: 0.88,
    elevation: 15,
    shiftRight: 0.05,
    // White plastic, dimmed to match the PlayStation.
    white: 0.35,
    exposure: 0.55
  },
  snes: {
    model: 'private/snes.vtm',
    zoom: 0.88,
    shiftRight: -0.02,
    // Grey plastic, lit like the PlayStation.
    white: 0.35,
    exposure: 1.05
  },
  nes: {
    model: 'private/nes.vtm',
    zoom: 0.78,
    // Lighter plastic than the SNES's, so a little less exposure.
    white: 0.35,
    exposure: 0.75
  },
  genesis: GENESIS,
  // No 32X model: it sat on top of a Genesis anyway.
  // The Genesis with a 32X in its cartridge slot: the 32X (an AI-generated mesh, decimated at export) added to
  // the Genesis glb under its Empty.005, so the Genesis keeps its glb patches. Its framing and fixes too.
  // The Genesis on a Sega CD (Model 1): the Sega CD (AI-generated, decimated at export) added under the Genesis
  // glb's Empty.005 the same way as the 32X (glb-addon.mjs), darkened from Tripo's grey to black.
  jaguar: {
    // AI-generated (Tripo); its shell repainted solid black with Henry's Jaguar logo and front branding
    // projected onto the texture (texture-logo / decal painter). The power button is his Red Glossy Plastic.
    model: 'private/jaguar.vtm'
  },
  mastersystem: {
    model: 'private/mastersystem.vtm'
  },
  tg16: {
    // AI-generated (Tripo), decimated at export; its two badges repainted with the real TurboGrafx-16 logo
    // (texture-logo.mjs), the repainted texture swapped into the glb.
    model: 'private/tg16.vtm'
  },
  segacd: {
    ...GENESIS,
    model: 'private/segacd.vtm',
    fix: (material) => {
      GENESIS.fix?.(material)
      if (material.name.startsWith('tripo_mat')) material.color.setScalar(0.35)
    }
  },
  sega32x: {
    ...GENESIS,
    model: 'private/sega32x.vtm',
    fix: (material) => {
      GENESIS.fix?.(material)
      // Tripo textured the 32X mid-grey; darkened to the Genesis's black plastic, keeping its texture's detail.
      if (material.name.startsWith('tripo_mat')) material.color.setScalar(0.3)
    }
  },
  arcade: {
    // A Taito Egret 29 cabinet (the stool left out), the Taito logo on its CRT (1.12:1).
    model: 'private/arcade.vtm',
    screen: { image: 'private/screen-arcade.jpg', material: 'Egret29_Screen.001', modelUv: true },
    // Tall and thin, so its height sets its size: seen more face-on, closer, in a taller view.
    spin: { elevation: 6, margin: 1.03, tall: true }
  },
  neogeo: {
    // The Neo Geo AES: black, with its gold logo.
    model: 'private/neogeo.vtm'
  },
  pcfx: {
    // The PC-FX tower (Henry's Tripo model, 2026-12-13), standing on its end.
    model: 'private/pcfx.vtm'
  },
  neogeocd: {
    // The top-loading Neo Geo CD (Tripo, mended in Blender 2026-12-13: Henry's logo and POWER print, the extra button off).
    model: 'private/neogeocd.vtm'
  },
  n64: {
    model: 'private/n64.vtm'
  },
  xbox: {
    model: 'private/xbox.vtm',
    zoom: 0.85,
    // The X on top took its colour from an image texture with no image (black in Blender), which glTF makes white.
    // The power and eject buttons and trim are pure-white mirror metal, which the floor's reflection blows out to
    // white blobs: darker, and nothing quite a mirror. The front's right-hand panel (Material.013) had a bump map,
    // which glTF exported as an all-black normal map: its normals all tilted, catching the cyan rim as a cyan stripe.
    fix: (material) => {
      if (material.name === 'Alpha.028') material.color.setScalar(0.009)
      if (material.name === 'Material.013') material.normalMap = null
      if (material.name.startsWith('Silver')) material.color.setScalar(0.15)
      material.roughness = Math.max(material.roughness, 0.3)
    }
  },
  xbox360: {
    model: 'private/xbox360.vtm',
    zoom: 0.82,
    elevation: 15
  },
  gamecube: {
    model: 'private/gamecube.vtm',
    zoom: 0.62,
    elevation: 22,
    white: 0.7
  },
  psp: {
    model: 'private/psp.vtm',
    spinTilt: 45,
    screen: { image: 'private/screen-psp.jpg', material: 'Screen', flipY: true },
    // Its roughness maps are fingerprints and smudges, which read as haze on the screen and blotches on the
    // shell: one even gloss instead (the body keeps its metalness map, which glTF packs in the same texture).
    fix: (material) => {
      if (material.name !== 'Screen' && material.name !== 'Body') return
      material.roughnessMap = null
      material.roughness = material.name === 'Screen' ? 0.05 : 0.3
    }
  },
  gb: {
    model: 'private/gameboy.vtm',
    spinTilt: 45,
    // Light grey plastic, like the NES.
    white: 0.35,
    exposure: 0.75,
    // The boot screen on the LCD (Material.004, a wave pattern in Blender). Its cover glass ('sccreen 001')
    // came out opaque white over it, so it's dropped from the glb (glb-drop.cjs; redo after a re-export).
    screen: { image: 'private/screen-gameboy.jpg', material: 'Material.004', flipY: true }
  },
  lynx: {
    // "Atari Lynx Mk1" by Prix Studios (CC BY 4.0, see NOTICE.md). Laid on its back at conversion (it was modelled standing).
    model: 'private/lynx.vtm',
    spinTilt: 45,
    // Every part shares one material: the screen is the Screen_geo node's.
    screen: { image: 'private/screen-lynx.jpg', material: 'AtariLynx_mat', node: 'Screen_geo_AtariLynx_mat_0' }
  },
  atari7800: {
    model: 'private/atari7800.vtm'
  },
  gamegear: {
    // Modelled standing up, laid on its back at conversion. Its LCD is painted into the shell's texture: a
    // screen panel (GG_LCD) was added over it for the export only, and the glass pane over it left out.
    model: 'private/gamegear.vtm',
    spinTilt: 45,
    screen: { image: 'private/screen-gamegear.jpg', material: 'GG_LCD' }
  },
  n3ds: {
    // A Nintendo 3DS, opened: on its base with its screens up, so no tilt. Turned to face the camera at export;
    // its screens' Glass (Blender glass, opaque white in glTF) dropped from the glb (glb-drop.cjs).
    model: 'private/3ds.vtm',
    screen: [
      { image: 'private/screen-3ds-top.jpg', material: 'Screen', node: 'Top_Screen', flipX: true, flipY: true },
      { image: 'private/screen-3ds-bottom.jpg', material: 'Screen', node: 'Bottom_Screen', swapAxes: true, flipX: true }
    ]
  },
  nds: {
    // A Nintendo DS Lite, opened (posed by its rig): it sits on its base with its screens up, so no tilt.
    model: 'private/nds.vtm',
    // Both LCDs share one material: each is its own node's (Blender's object names, as three.js spells them).
    screen: [
      { image: 'private/screen-nds-top.jpg', material: 'Screen.002', node: 'LCD_Top_Screen' },
      { image: 'private/screen-nds-bottom.jpg', material: 'Screen.002', node: 'LCD_Bottom_Screen', flipY: true }
    ],
    // A black DS Lite, but its plastics are Blender node groups glTF can't carry: the textured ones came out
    // as their bare (white) albedo, and the lid's dark-navy glitter as a white mirror. Their colours back.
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
    // A Game Boy Advance SP, opened: it sits on its base with its screen already up, so no tilt.
    model: 'private/gba.vtm',
    screen: { image: 'private/screen-gba.jpg', material: 'Screen' }
  },
  gbc: {
    model: 'private/gameboycolor.vtm',
    spinTilt: 45,
    // The boot screen; the screen's glass is a separate dark part (M_Screen) inside its printed border (M_Border).
    screen: { image: 'private/screen-gameboycolor.jpg', material: 'M_Screen', flipY: true }
  },
  saturn: {
    model: 'private/saturn.vtm',
    zoom: 0.85,
    white: 0.525
  },
  ps2: {
    model: 'private/ps2.vtm',
    zoom: 0.95
  },
  psx: {
    model: 'private/psx.vtm',
    zoom: 0.93,
    white: 0.35,
    exposure: 1.05
  },
  dreamcast: {
    model: 'private/dreamcast.vtm',
    zoom: 0.72,
    // White plastic: the white lights at full strength wash it out.
    white: 0.45
  }
}

/** Tabs with a backdrop of their own that isn't a console: Apps' TV, Video's VHS tapes, Music's turntable (Henry 2026-12-08). */
export const NOT_CONSOLES = new Set(['apps', 'media', 'music'])
