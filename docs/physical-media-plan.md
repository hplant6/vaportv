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
| 1 | **Keep case** (DVD-style) | PS2, PS3, PS4, Xbox, Xbox 360, Wii, Wii U, GameCube (shorter), Switch (narrow), DS/3DS, PSP, Vita (small); **Steam** (a plain DVD case) | One model, sized per system | Coloured plastic shell + clear sleeve film over the insert | To build |
| 2 | **Jewel case** | PlayStation, Saturn, Sega CD, Dreamcast, 3DO, PC Engine CD, Neo Geo CD | Clear hard plastic + tray | Clear, glossy; tray black or clear | To build |
| 3 | **Cardboard box** | NES, SNES, N64, Game Boy / Color / Advance, Atari 7800, Jaguar, Lynx | Today's block, re-skinned | Printed card: paper grain, worn edges | Re-skin of today's shape |
| 4 | **Sega clamshell** | Genesis, Master System, Game Gear, 32X; **Arcade** and **Neo Geo** (the same black box Neo Geo games came in) | Keep case variant, ridged | Black plastic + clear sleeve film | Variant of 1 |
| 5 | **VHS clamshell** (Video tab) | Films and shows | `vhs.glb` | Black case, clear outer film, printed sleeve | Model on hand |
| 6 | **Record sleeve** (Music tab) | Albums | Thin square jacket in a loose clear outer sleeve | Card jacket + soft crinkled poly sleeve | Thinner shape + plastic |
| 7 | **Standard box** | Apps | Today's rounded card, unchanged | — | Done |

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
