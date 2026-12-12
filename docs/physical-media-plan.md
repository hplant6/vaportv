# Physical media: what each case needs

Henry, 2026-12-11: the list view's 3D cases (BoxStage) read well on a monitor but not on the big
TV: a cover on a black block. The next step is real physical media: the right case for each
system, with its sides, spine and plastic. This is the catalog of what that takes.

## Where things stand

- **BoxStage** builds one shape for everything: a rounded block, the cover on its faces, black
  sides. The only things that change per system are depth (`DEPTH`) and a few `SHAPES`
  (music square, app card).
- **Per-game images we already have** (ES-DE `downloaded_media/<system>/`): `covers` (front),
  `3dboxes` (a pre-rendered box at an angle, showing the real spine), `physicalmedia` (the disc
  or cartridge), `fanart`, `marquees`, `screenshots`. **No `backcovers`**: 0 on disk for every system.
- **Cover resolution is low:** ES-DE covers are about 486×680. On the 4K TV the case shows a
  cover around 1,400px tall, about 2× upscaled. This is probably part of why it looked soft on
  the TV, whatever case we build.
- **Models on hand:** the website's `img/scene/models/vhs.glb` is a full VHS clamshell: `CaseBody`,
  `Glass` (the clear plastic over the sleeve), `Sleeve`, `VHS` + `VHS_Tape`, with 10 sleeve
  designs. The sleeve texture is a flat print layout (back | front | spine | flaps), so a title's own
  sleeve can be painted into the same layout at runtime. The 10 stock sleeves are real blank-tape
  brands (JVC etc.): use the model and layout, never ship their prints.

## Case families

Grouping systems by the physical object keeps this to seven builds rather than forty.

| # | Family | Systems | Case | Plastic / finish | Status |
|---|---|---|---|---|---|
| 1 | **Keep case** (DVD-style) | PS2, PS3, PS4, Xbox, Xbox 360, Wii, Wii U, GameCube (shorter), Switch (narrow), DS/3DS, PSP, Vita (small); **Steam** (a plain DVD case) | One model, sized per system | Coloured plastic shell (the clear sleeve film left out, Henry 2026-12-11) | Built 2026-12-11 (a0cbea7, 5bbe610) |
| 2 | **Jewel case** | PlayStation, Saturn, Sega CD, Dreamcast, 3DO, PC Engine CD, Neo Geo CD | Clear hard plastic + tray | Clear, glossy; tray black or clear | Built 2026-12-11 (Henry's cd.blend → jewel-case.vtm; no disc); wired for psx, saturn, segacd, dreamcast, tgcd |
| 3 | **Cardboard box** | NES, SNES, N64, Game Boy / Color / Advance, Atari 7800, Jaguar, Lynx | Square-edged box built in code (components/cardboardBox.ts) | Printed card: paper grain, worn edges and corners; sides in the cover's edge colour with system + title | Built 2026-12-11 |
| 4 | **Sega clamshell** | Genesis, Master System, Game Gear, 32X; **Arcade** and **Neo Geo** (the same black box Neo Geo games came in) | Built in code (components/segaClamshell.ts) from Henry's photos of an empty case: square black shell, open edge = black lid / seam / grey back half / latch; no holes or hang tab | Black plastic, cover edge to edge | Built 2026-12-12: Genesis/Mega Drive, 32X, Master System, Game Gear, Neo Geo, Atari 2600/5200 (Jaguar, 7800 and TG-16 are cardboard, Henry); Arcade and Apps in the cardboard box (Henry) |
| 5 | **VHS sleeve** (Video tab) | Films and shows | One tape from apps.blend (vhs-single.blend → vhs-case.vtm): a cardboard slipcase, not a clamshell | Printed card sleeve, black cassette flush in its open right edge | Built 2026-12-11 |
| 6 | **Record sleeve** (Music tab) | Albums | Thin square jacket in a loose clear outer sleeve, the LP slid out of its right side | Card jacket + poly sleeve (built in code: components/recordSleeve.ts, no model) | Built 2026-12-11 |
| 7 | **Standard box** | Apps | Today's rounded card, unchanged | — | Done |

## Keep case model (built 2026-12-11)

Split from Henry's BlenderKit "PS5 games" set (`OneDrive/Desktop/vaporTV assets/3D/game-dvd.blend`;
the single case is saved as `game-dvd-single.blend`, collection "DVD single"). Exported to
`~/.config/vaportv/models/cases/dvd-case-<colour>.glb` (private, about 270 KB each, not in the repo).

- **Three parts:** `Case` (the plastic shell), `Insert` (the printed cover, 0.2mm proud of the
  shell), `Film` (the clear sleeve over it, base mesh without the subdivision, 4,260 vertices).
- **Size:** 137 × 172 × 14 mm (a Blu-ray / PS5 case). DVD-height systems (PS2, Xbox, Wii, Wii U,
  GameCube, Steam) stretch it to 190mm; Switch narrows it (see sizes below).
- **The insert's UV (`wrap`)** is one image laid out like a real insert, left to right:
  **back | spine | front**, aspect 1.672 : 1 (back and front each 0.4762 of the width, spine the
  middle 0.0476), top of the image at the top of the case. The front faces +X in Blender (−Z in three.js
  after the Y-up export), the spine is on its left.
- **Colours exported:** black, blue, green, red, white, clear, cerulean. They're plain Principled
  materials (the original's procedural plastic doesn't export); the app can just as well recolour
  `Case` at runtime and use one file.

## What each system's case looks like

From the keep case reference table ([Wikipedia: Keep case](https://en.wikipedia.org/wiki/Keep_case))
and case-size references ([CoverStitch](https://coverstitch.io/dimensions.html),
[Slabbed](https://slabbed.studio/en-au/blogs/news/video-game-case-sizes-ps5-ps4-xbox-nintendo-switch),
[Trevor Tyler Lee](https://www.trevortylerlee.com/posts/39-video-game-case-dimensions/)). Sizes are
height × width × depth in mm; where sources disagree it says so.

| System | Case colour | Size | Export |
|---|---|---|---|
| PS2 | Black (NTSC); dark blue in PAL from 2001; silver Platinum, red Greatest Hits | 190 × 135 × 14–15 (DVD) | black |
| PS3 | Translucent white / clear | ~171 × 135 × 13 (Blu-ray) | clear |
| PS4 | Translucent blue | ~171 × 135 × 13 | blue |
| PS5 | Translucent blue | ~171 × 135 × 13 | blue |
| Xbox | Black | 190 × 135 × 15 (DVD) | black |
| Xbox 360 / One / Series | Translucent green | 190 × 135 × 14 (DVD) | green |
| GameCube | Black (NA, EU); clear in Japan | Sources disagree: DVD size, or 149 × 107 × 17 (JP) | black |
| Wii | White | 190 × 135 × 14 | white |
| Wii U | Bright cerulean | 190 × 135 × 14 | cerulean |
| Switch | Red (sources only confirm Switch 2's red; Switch 1 is red too) | ~170 × 105 × 10 | red |
| DS / 3DS | White (DS clear/white; New 3DS EU black) | 135 × 122 × 12–15 | white |
| PSP | Clear | Sources disagree: 180 × 110, or 168 × 99 × 14 | clear |
| PS Vita | Blue | 135 × 105 × 12 | blue |
| Steam (Henry) | Black DVD case | 190 × 135 × 14 | black |

## Shared assets (made once)

### Materials

| Material | Maps | Used by |
|---|---|---|
| Clear sleeve film (the plastic over a keep case's insert) | normal (faint ripples), roughness, edge highlight | 1, 4, 5 |
| Hard clear plastic (jewel case) | roughness, slight tint, edge refraction (fake) | 2 |
| Coloured case plastic | colour + roughness per system, light texture normal | 1, 4, 5 |
| Cardboard | paper-grain normal, roughness, edge-wear mask | 3, 6 |
| Poly outer sleeve (records) | crinkle normal, roughness, open-top lip | 6 |
| Disc / cartridge surface | iridescent disc rings; cart plastic | only if a case opens (later) |

### Models / geometry

| Model | Notes |
|---|---|
| Keep case | Rounded shell, spine ridges, film lip around the edges. Sizes: DVD (PS2/PS3/PS4/Xbox/360/Wii/Wii U), GameCube (shorter), Switch (narrow), DS/3DS, PSP (UMD), Vita |
| Sega clamshell | Keep case with the ridged Genesis-era shell, a bit taller |
| Jewel case | Lid, tray and hinge; the inlay shows through the back |
| Cardboard box | Today's block, square-edged, with flaps implied by a top seam |
| VHS clamshell | From `vhs.glb`; check its scale and UVs against the sleeve layout |
| Record jacket + poly sleeve | Jacket ~1% as deep as it is wide; the outer sleeve a little larger, open at one edge |

### Spine and back templates (per system)

Spines aren't scraped, so they're generated: a system band + the title (rotated), drawn into the
case's texture at runtime. Each system needs a template:

| System | Spine | Case colour |
|---|---|---|
| PS2 | Black, "PlayStation 2" logo at top | Black |
| PS3 | Black/silver band, PS3 logo | Clear, blue tint (check) |
| PS4 | Blue band, PS4 logo | Blue |
| Xbox | Black/green band, Xbox logo | Black |
| Steam | Plain DVD case: Steam logo + title | Black (check) |
| Xbox 360 | Green band, 360 logo | Green |
| Wii | White, Wii logo | White |
| Wii U | Blue band, Wii U logo | Blue |
| GameCube | Black, GameCube logo | Black |
| Switch | Red band at top, Switch logo | Red |
| DS / 3DS | White/black band, logo | Clear/white |
| PSP / Vita | Black/blue band, logo | Clear / blue |
| PlayStation | Black left strip, PS logo | (jewel) |
| Saturn / Sega CD / Dreamcast | System logo strip | (jewel) |
| NES / SNES / N64 / GB family | Printed card spine: system logo + title | (cardboard) |
| Genesis / Master System / Game Gear | Insert spine: system logo strip + title | Black |
| Arcade / Neo Geo | Insert spine: title (Neo Geo logo for Neo Geo) | Black |
| VHS (Video) | Title rotated, year | Black case |
| Record (Music) | Artist — Album | (card) |

The system logos already exist for the tabs (the More tiles' logos), so they can be reused.

## Per-title images

| Image | Games (ES-DE) | Steam | Video (Emby) | Music |
|---|---|---|---|---|
| Front | `covers` (~486×680, low) | library capsule 600×900 | poster | album cover |
| Spine | generated (or cropped from `3dboxes`, ~25px wide: too small) | generated | generated | generated |
| Back | **missing**: turn on ES-DE's back cover scraping, else generate (screenshots + description) | generated (screenshots + description) | generated (backdrop + overview) | generated (track list) |
| Disc / cart | `physicalmedia` (have) | — | — | — |

## Open questions for Henry

1. ~~Steam and Arcade~~ decided (Henry 2026-12-11): Steam a DVD case, Arcade the Sega/Neo Geo black clamshell, Apps today's standard box.
2. **Back covers:** scrape them (ES-DE can, and it takes a re-scrape), or generate them?
3. **Cover resolution:** look for higher-res fronts for consoles (the same problem that parked
   the Slate Shelf), or accept the soft upscale?
4. **Order:** start with the box's own tabs (Switch, PS3, Xbox 360, Xbox, Steam, Video, Music)
   before the long tail.

## Suggested order

1. Records (Music): thinnest change: a shape tweak + poly sleeve material.
2. VHS (Video): model on hand; build the runtime sleeve painter (poster, spine, back) on its layout.
3. Keep case, with the spine painter: covers six of the box's tabs, Steam included.
4. Sega clamshell, as a keep case variant: Arcade and Neo Geo too.
5. Jewel case.
6. Cardboard re-skin.
