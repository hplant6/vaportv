# Making it yours

Change what's behind pistonTV, what the screensaver shows, what sits in Home's corners, and the sounds under it all.

## Backdrops

The moving picture behind pistonTV is its **backdrop**. **Settings → Backdrop** chooses the default, behind every screen. Home and any tab can have one of their own instead:

- **Home**: **Settings → Home → Backdrop**.
- **A tab**: its **Customize** (at the bottom of its list) → **Backdrop**. It changes behind the window as you choose.

Both offer **Same as default**, or any backdrop. So Home can be a quiet sea while the Steam tab rains, say. Moving between screens with different backdrops fades from one to the next.

| Backdrop | What it is |
|---|---|
| **Sea** | The sea, following the time of day |
| **City Rain** | A wet street at night, the city in a puddle |
| **Dot Wave** | A field of dots rolling in slow swells, in focus across the middle |
| **Hex Field** | Hexagonal columns rising and falling in waves, in the theme’s orange (or another palette) |
| **Northern Lights** | A snowy valley under the aurora, always at night |
| **Gradient Drift** | Bold gradients folding through each other |
| **Chromatic Waves** | Colour-split lines rolling on navy |
| **Star Tunnel** | Drifting down a tube of stars |
| **Your videos** | Your own videos and pictures (see below). Shown once you've added one |

Some backdrops have their own options, as drop-downs at the end of their row in **Settings → Backdrop**. Each is one setting, wherever that backdrop shows:

- **Time** (Sea): **Auto** follows the clock, or pin it to **Dawn**, **Day**, **Sunset** or **Night**.
- **Colours** (Hex Field): **pistonTV** (the theme’s own orange and gold, and the default), Ocean, Violet, Emerald or Graphite.
- **Colour** (Dot Wave): Grey, Orange, or the neon gradients Cyan (cyan, blue and pink) and Violet (violet, pink and cyan). **Speed**: Still, Slow, Gentle or Lively (Still freezes the swells and draws nothing more).
- **Speed** (Gradient Drift): **Slow**, **Gentle** or **Lively**: once round every two minutes, every minute or every 30 seconds.
- **Colours** (Star Tunnel): Nebula, Starlight, Ice or Ember.
- **Plays** (Your videos): one to loop, or **Shuffle all**.

### Consoles

Each console's tab shows that console in 3D, turning slowly in its list on the left, over the tab's backdrop.

Each tab with a list down its left shows its own console turning slowly at the top of the list: a Steam Deck on Steam, a Taito Egret 29 cabinet on Arcade, a pile of VHS tapes on Video, and each console on its own tab. On the **More** screen, the tile you rest on turns too. **Spinning consoles** in [Performance](#performance) switches them off, leaving just each console's logo.

## Performance

**Settings → Performance** sets how hard pistonTV works your machine, like a game's graphics settings. At the top, **Made for** picks everything below it at once:

| Preset | For | Sets |
|---|---|---|
| **Fast computer** | A gaming PC with its own graphics card | Everything at its best |
| **Average computer** | A Steam Deck, a mini PC | Backdrops at 1080p, consoles a little softer |
| **Slow computer** | Older or low-power machines | Lighter backdrops, flat panels, consoles still |

On its first run, pistonTV looks at the machine (its graphics, processor and memory), picks one and marks it **Recommended**. Change any setting below by hand and the preset shows **Custom**; pick a preset to go back to it.

| Setting | Choices |
|---|---|
| **Backdrop quality** | **Full** (a 4K screen drawn at 4K where a backdrop can), **1080p**, or **720p, 30 fps** |
| **Panel effects** | **Full** (lit 3D panels and frosted glass) or **Simple** (flat panels) |
| **Consoles sharpness** | How sharp the Consoles screensaver draws them: **High** (full resolution), **Medium** (1080p), **Low** (softer, 30 fps) |
| **Visualizer** | Now playing's visualizer: **Fast machine**, **Slow machine** (half the resolution, 30 fps) or **Off** |
| **Spinning consoles** | On, or just each console's logo |

On battery (a Steam Deck in your hands), backdrops draw at most 30 frames a second whatever's set.

## Your own videos and pictures

You can use your own videos or pictures as the backdrop.

1. Go to **Settings → Backdrop → Add your own** and choose **Add a picture or video**.
2. Pick the file from a USB drive, an SD card or the box itself.
3. pistonTV copies it into `~/Pictures/pistonTV Backdrops` (on a box that had pistonTV before its rename, still `~/Pictures/vaporTV Backdrops`) and shows it straight away. Videos play muted, on a loop.

Pictures can be JPG, PNG, WebP, GIF or AVIF; videos MP4, WebM, MKV, MOV or M4V.

Once you've added one, **Your videos** is a backdrop like the others: the default, Home's or a tab's. Its row's **Plays** drop-down picks one to loop (a video fades back into its start), or **Shuffle all** to play them all in random order, fading from one to the next. Below the list:

- **In the shuffle** (while shuffling): switch off any you'd rather not see. They stay in the list to loop on their own.
- **Remove a video**: pick one and choose **Remove**. It's deleted from `~/Pictures/pistonTV Backdrops`, and can't be undone.

> **Tip:** a short, slow video that starts and ends on a similar picture loops best.

## Screensaver

The screensaver starts when nothing has been pressed for a while, only while pistonTV is on screen. Any button wakes it. Set it up in **Settings → Screensaver**.

- **Test the screensaver**, at the top, starts it now as you've set it up.
- **Screensaver** sets when it starts: **Off**, or after **5**, **10**, **15** or **30 minutes**.
- **Style** sets what it shows:

| Style | What it shows |
|---|---|
| **Slideshow** | Game art and your photos |
| **Living backdrop** | The backdrop, with a big clock |
| **Consoles** | Each of your consoles in turn, 5 seconds apiece |
| **Clock & weather** | The clock and temperature, on black |

For every style but Slideshow, **Clock position** puts the clock in the **Top left**, **Bottom left** or **Center**, or **Moving**, a new spot every minute. Moving is safest for OLED TVs.

### The slideshow

**Slideshow pictures** chooses what's mixed in:

- **Game art**: banners from your Steam and console games.
- **Steam screenshots**: ones you take in games.
- **Your photos**: pictures in your screensaver folder, `~/Pictures/Screensaver`. Each folder inside it is shown as an album.

Switch on **Photo details** to show when each of your photos was taken, and its album. While the slideshow runs, the D-pad steps back and forward through the pictures without ending it.

With nothing switched on, or nothing to show, you get the clock instead.

## Home

**Settings → Home** sets out the Home screen.

### Home's rows

- **Home recents layout**: **Rows** (poster art, scroll sideways) or **Grid** (wide art, scroll down).
- **Favorite apps layout**: **Carousel** (one row, scroll sideways) or **Grid** (two rows, scroll down). To choose which apps are there, open the **Apps** tab, pick an app and press **Y** to put it on Home or take it off.
- **Game playlists**: your own lists of games, each a row on Home, a list on a console's tab, or both. Pick one to choose where it shows (**Show on**) and to take games out; **New playlist** makes one. Press **X** on a game to put it in one.

Two more rows turn up on their own:

- **Continue watching**: films and episodes you're part way through, once you've connected a media server (see [The Video tab](video.md)).
- **Music**: your liked songs, favourite albums and any playlist you've set to **Show on Home** (see [The Music tab](music.md)).

### The info panels

**Left info panel** and **Right info panel** (the top bar's two corners) each show one of these, or **Nothing**. Each choice shows how it will look.

- **Temperature & date**
- **Time**
- **Date**
- **Weather**
- **pistonTV logo**, its colours drifting
- **Battery** (on a device with one, such as a Steam Deck)
- **CPU use**, **CPU temperature**, **GPU use** and **GPU temperature**

**CPU & GPU temperature** chooses **Celsius** or **Fahrenheit** for those two.

The weather's place and unit are in **Settings → General → Weather**. **Location** is guessed from your internet address; choose it to type a town or city instead, or go back to **Automatic**. **Temperature** is **Automatic** (by country), **Fahrenheit** or **Celsius**.

## Tabs

**Settings → Tabs** chooses which tabs are in the **Top bar** (up to nine, with Home always first), which go on the **More** screen, and which are **Off**. A picks a tab up; up and down move it.

## Sound

Background sound plays in two layers: music, with **ambience** under it. Both are in **Settings → Audio**.

- **Ambience**: the sounds of a place under the music. Four come with pistonTV: **Rain**, **Crickets**, **Ocean waves** and **Birdsong**. Choose one, **Shuffle** for all of them, or **None**.
- **Add a sound** copies an audio file from a USB drive, SD card or the box into the `Ambience` folder of your music (`~/Music/Ambience`), to choose under Ambience.
- **Volume**, at the top, has a slider for **Music** and one for **Ambience** (0 to 100: A picks one up, left and right set it). Ambience's is dimmed while it's set to **None**.
- **Background music** is there too: see [The Music tab](music.md).
- **Music sources**, at the bottom of Background music, opens the Music tab's **Customize** on **Sources**: where your music comes from.

## The intro

**Settings → General → Intro** chooses the short video that plays as pistonTV starts: **pistonTV**, **Off**, or one of your own. Put a video in `~/Videos/pistonTV Intros` (on a box that had pistonTV before its rename, still `~/Videos/vaporTV Intros`) and it's listed there too.

## If something's wrong

- **A setting described here isn't there:** some only show while they apply. **Clock position** only for styles other than Slideshow, and **Your videos** only once you've added one.
- **The backdrop or consoles are slow or stutter:** in **Settings → Performance**, pick **Average computer** or **Slow computer**, or turn down one setting at a time.
- **A backdrop doesn't show and the sea is there instead:** that backdrop couldn't run on this machine, so pistonTV put the sea in its place.
- **The weather is for the wrong town:** choose your town in **Settings → General → Weather → Location**.
- **Your photos aren't in the slideshow:** check they're in `~/Pictures/Screensaver` and **Your photos** is on under **Slideshow pictures**.
