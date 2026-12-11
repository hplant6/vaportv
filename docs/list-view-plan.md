# List view (plan and build, 2026-12-11)

**Built, steps 1–5** (branch esde-metadata): the option, the list, the Filters panel (L2), the 3D
box, the video frame. Changed from the plan on the way (Henry): the type is the theme's own body
font, not Alpha's; the box is the cover on a black board, almost straight on, facing left (towards
the list), its right and top edges showing; the video frame faces left with it. Still to do: the
checks on the box (step 6), a Year filter, ES-DE's real box scans for the board (SNES/N64 wide).

A whole-tab layout for the game tabs, after ES-DE's Alpha theme (Videos – Videos variant): a list
of names on the left with the selected game as a big title at the top, its details under it, and
the game's box floating in 3D on the right with its gameplay video beside it. Henry's calls:

- **A theme style option**, in both themes: Settings → Theme → Layout → *Game tabs: Sections / List*.
  Whole-tab: in List, a tab is only the list (no stacked sections, no left bar).
- **Every game tab**: the consoles, Arcade and Steam. Video and Music keep their layouts.
- **Filters slide in** from the right, hidden until asked for.
- **Under the title: the Shelf's details**: the facts line and the synopsis.
- **Real 3D boxes, built live** (three.js), with the **gameplay video** floating over the box's lower left.

## What Alpha does (and we copy)

Noted from Henry's ES-DE (alpha-es-de, glist-video.xml), background and line graphic ignored:

- The selected game is always at the top. No rows above it, no highlight bar: being the big title
  *is* the selection. Down promotes the next game into the title; the rest slide up.
- Under the title: details, then a gap, then the next few games as plain text rows, left-aligned
  to the title's edge, smaller and a little dimmer. Nothing else on those rows.
- Bottom left: the count, games and favourites.
- Right: the box, large, its bottom fading; the video overlapping its lower left, in front.
- Changes fade (instantFade); nothing slides sideways.

## The screen

```
+--------------------------------------------------------------+
| SNES (console logo)                                          |
| Super Metroid                          +----------+          |
| SNES · 1994 · Action · Nintendo · 1 player · Unplayed        |
| Samus returns to Zebes to ...          |   3D     |          |
|                                   +-------+ BOX  |          |
| Super Punch-Out!!                 | VIDEO |------+          |
| Super R-Type                      +-------+                  |
| Super Tennis                                                 |
| Super Turrican                                               |
| 412 games  ★ 12                         L2 Filters           |
+--------------------------------------------------------------+
```

- **Left (about 46% of the width):** the console's logo; the title in the display font's Bold; the
  Shelf's facts line and synopsis (shared code: `shelfFactsOf`, `synopsisOf`, the details hook);
  four or five upcoming rows; the count at the foot. The list doesn't wrap at the ends.
- **Right:** one three.js canvas with the box; the video as an HTML `<video>` in a floating frame
  (a CSS 3D tilt and shadow), not a video texture: cheaper, and it can be hidden on its own.
- **Filters (L2, the "Left bar" button, which has no bar to show in List):** a panel sliding in
  from the right edge over the media, with what the left bar and the toolbar hold today: the list
  (All games, Recents, Favorites, playlists, Steam collections, Arcade's boards), Sort, Genre and
  Year. B or L2 closes it. The list keeps its place where it can.

## Controls

Up/down move the selection (held: faster, as the grids do); A plays; Y favourite; X playlist;
Start game options; L1/R1 change tabs; L2 Filters. The controls guide (R2) names L2 "Filters"
while in List. No new buttons: every assignable one is taken.

## The 3D box

- A rounded box mesh; the **front** is the game's cover (the card's: SteamGridDB, then ES-DE, then
  libretro); its proportions come from the cover image (an SNES box is landscape, a PS2 case tall).
- **Spine and sides:** the cover's own edge strip, stretched and darkened, so every box has a
  believable spine without extra art. Depth by kind: a thin case for disc consoles (PS, GameCube,
  Wii, Switch), a deep carton for cartridge boxes. A per-console table, default carton.
- **Back face:** dark.
- **Light and shadow:** one key light from the upper left, as the Studio set's; a soft contact
  shadow under it.
- **Motion:** a slow float (a few px of bob) and a gentle yaw sway; on a new game the old box
  fades and the new one turns in a little as it fades up. Reduced motion: still.
- **Cost:** one canvas, drawn only while something moves; paused when the tab isn't showing or a
  game runs; held to 30fps on battery (pace.ts). Covers are textures loaded once and kept for the
  few games around the selection.

## The video

ES-DE's clip (`details.video`), muted, looping, after the cursor settles (the Shelf's 150 ms); the
screenshot shows in the frame until it plays. No clip: the screenshot stays; no screenshot either:
the frame is hidden. Steam games have no clip: the frame shows the game's hero or wide art.

## Building it, in steps

1. **The option:** `tabLayout: 'sections' | 'list'` in the renderer theme state (as the Shelf's
   switch), shown in Settings → Theme for both themes; `useTabLayout()`.
2. **ListView** (renderer/screens/ListView.tsx), used by Library.tsx in place of the side bar and
   sections when List is on: the left column, keyboard/pad movement, the count. Flat at first (the
   cover as a plain image) to get the list right.
3. **Filters panel:** the left bar's lists and the toolbar's Sort/Genre (and Year, from the bar's
   Years) moved into a sliding panel; L2 opens it in List.
4. **The 3D box** (renderer/components/BoxStage.tsx, three.js), replacing the flat cover.
5. **The video frame.**
6. **Checks:** tests for the list's movement and filtering; screenshots on the PC dev build
   (ES-DE data on P:); then the box (Steam Deck-class GPU: watch the frame time with the box and a
   video playing).

## Still to settle (defaults in brackets)

- Title as text, or the game's logo where ES-DE has one? (text, as Alpha)
- How many upcoming rows? (as many as fit: about five)
- Does the media side show anything for Steam games without a clip? (their hero art in the frame)
