# pistonTV

Copyright (C) 2026 Henry Plant

pistonTV is free software: you can redistribute it and/or modify it under the terms
of the GNU General Public License as published by the Free Software Foundation,
either version 3 of the License, or (at your option) any later version. See
[LICENSE](LICENSE). It comes with no warranty.

## Included third-party work

| What | Where | Author | Licence |
|---|---|---|---|
| "Atari Lynx Mk1" 3D model (the Lynx tab's console), laid flat, textures resized and compressed, a game screenshot laid on its screen | `models/lynx.glb`, shipped encrypted as `private/lynx.vtm` | Prix Studios, [sketchfab.com/3d-models/atari-lynx-mk1-19163d8c9a464eda85977f245b3e6525](https://sketchfab.com/3d-models/atari-lynx-mk1-19163d8c9a464eda85977f245b3e6525) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| The amber studio (the Console Studio screensaver's set): a Blender render of the empty set, and its floor, wall, camera and lights | `src/renderer/public/studio/set-b.webp`, `set-b.glb` | Made with an AI generation service (its product taken out), rendered for pistonTV's website | pistonTV's own |
| Console logos (each console tab's left bar) | `src/renderer/src/assets/logos/` | From the media of the Alpha theme for ES-DE | Trademarks of their owners, used only to name each console |
| D-pad left and right icon (the video player's Scrub hint) | `src/renderer/src/assets/buttons/dpad_leftright.svg` | From the help icons of the Alpha theme for ES-DE | As the theme's own |
| Layered blend-mode gradients that follow the pointer (Gradient Drift backdrop), the pointer moved round the screen's edges instead | `src/renderer/src/background/DriftBackground.tsx` | TODO: the pen's author (Henry to supply) | TODO |
| "GLSL Sample027" (Chromatic Waves backdrop), with itshenry.me's tuning | `src/renderer/src/background/WavesBackground.tsx` | Web_yuki1027 (CodePen) | MIT (CodePen public pen) |
| "Star Tunnel" (Star Tunnel backdrop), with itshenry.me's tuning | `src/renderer/src/background/StarTunnelBackground.tsx` | alphardex (CodePen, pen XWZKzjE) | MIT (CodePen public pen) |
| Asphalt textures (`road/`) and HDR sky (`shanghai_bund_2k.hdr`) (City Rain backdrop) | `src/renderer/public/backdrops/rain/` | Poly Haven, via Faraz Shaikh's "Puddle in rain" demo | CC0 |
| Rain sound (`rain.mp3`, light-rain-109591) | `src/renderer/public/music/` | Pixabay, via Faraz Shaikh's "Puddle in rain" demo | Pixabay Content License (use within an app) |
| Crickets (`crickets.ogg`): "Layered Cricket Ambience (Seamless Loop)", freesound.org/s/852484 | `src/renderer/public/music/` | kkenny101 (re-encoded to Opus) | CC0 |
| Ocean waves (`ocean-waves.ogg`): "Calm ocean waves", freesound.org/s/578524 | `src/renderer/public/music/` | SamsterBirdies (re-encoded to Opus) | CC0 |
| Birdsong (`birdsong.ogg`): "Binaural Birds LOOP 1", freesound.org/s/468449 | `src/renderer/public/music/` | maarten91 (re-encoded to Opus) | CC0 |
| "Any Kind of Black Magic Darkness Will Be Removed" (`zabriskie-any-kind-of-black-magic-darkness-will-be-removed.ogg`), from *Mayor Feedback* (2025) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "Cut to Rip Torn" (`zabriskie-cut-to-rip-torn.ogg`), from *Mayor Feedback* (2025) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "Hitchcock Would Have Fucked Up Charade" (`zabriskie-hitchcock-would-have-fucked-up-charade.ogg`), from *Angie's Sunday Service* (2022) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "I Fuck You Not" (`zabriskie-i-fuck-you-not.ogg`), from *Mayor Feedback* (2025) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "I Hope to Be Able to Live the Rest of My Life Without Ever Having to Make That Choice" (`zabriskie-i-hope-to-be-able-to-live.ogg`), from *I Want You to Think About Me* (2026) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "What If She Doesn’t Need a Scarf?" (`zabriskie-what-if-she-doesnt-need-a-scarf.ogg`), from *I Want You to Think About Me* (2026) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "Your Journey Is Resuming Now" (`zabriskie-your-journey-is-resuming-now.ogg`), from *Abandon Babylon* (2021) | `src/renderer/public/music/` | Chris Zabriskie, [chriszabriskie.com](https://chriszabriskie.com) (re-encoded to Opus from the Bandcamp FLAC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| "Title Screen" (`retro-junkala-title-screen.ogg`), from the *Retro Game Music Pack* | `src/renderer/public/music/` | Juhani Junkala, via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the WAV) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| "Level 1" (`retro-junkala-level-1.ogg`), from the *Retro Game Music Pack* | `src/renderer/public/music/` | Juhani Junkala, via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the WAV) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| "Level 2" (`retro-junkala-level-2.ogg`), from the *Retro Game Music Pack* | `src/renderer/public/music/` | Juhani Junkala, via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the WAV) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| "Level 3" (`retro-junkala-level-3.ogg`), from the *Retro Game Music Pack* | `src/renderer/public/music/` | Juhani Junkala, via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the WAV) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| "Chiploop" (`retro-elal-chiploop.ogg`) | `src/renderer/public/music/` | Aron Ben Elal (iamoneabe), [opengameart.org/content/chiploop](https://opengameart.org/content/chiploop) (re-encoded to Opus from the MP3) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| "Time Up" (`retro-shiru-time-up.ogg`) | `src/renderer/public/music/` | Shiru (shiru8bit), [opengameart.org/content/8-bit-chiptune-time-up](https://opengameart.org/content/8-bit-chiptune-time-up) (re-encoded to Opus from the FLAC) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| "Moonlight" (`retro-shiru-moonlight.ogg`) | `src/renderer/public/music/` | Shiru (shiru8bit), [opengameart.org/content/8-bit-chiptune-moonlight](https://opengameart.org/content/8-bit-chiptune-moonlight) (re-encoded to Opus from the FLAC) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| "Intruder Alert" (`retro-shiru-intruder-alert.ogg`) | `src/renderer/public/music/` | Shiru (shiru8bit), via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the FLAC) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| "Voidfiller" (`retro-shiru-voidfiller.ogg`) | `src/renderer/public/music/` | Shiru (shiru8bit), via [opengameart.org](https://opengameart.org) (re-encoded to Opus from the FLAC) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| "Jump2Sky" (`retro-oblidivm-jump2sky.ogg`) | `src/renderer/public/music/` | Music by Oblidivm, [oblidivmmusic.blogspot.com](https://oblidivmmusic.blogspot.com), via [opengameart.org](https://opengameart.org) (re-encoded to Opus) | Free to use with this credit, per the artist's notes and OpenGameArt listing |
| "Survive" (`retro-oblidivm-survive.ogg`) | `src/renderer/public/music/` | Music by Oblidivm, [oblidivmmusic.blogspot.com](https://oblidivmmusic.blogspot.com), via [opengameart.org](https://opengameart.org) (re-encoded to Opus) | Free to use with this credit, per the artist's notes and OpenGameArt listing |
| "The Labyrinth" (`retro-oblidivm-the-labyrinth.ogg`) | `src/renderer/public/music/` | Music by Oblidivm, [oblidivmmusic.blogspot.com](https://oblidivmmusic.blogspot.com), via [opengameart.org](https://opengameart.org) (re-encoded to Opus) | Free to use with this credit, per the artist's notes and OpenGameArt listing |
| "The Undefeated" (`retro-oblidivm-the-undefeated.ogg`) | `src/renderer/public/music/` | Music by Oblidivm, [oblidivmmusic.blogspot.com](https://oblidivmmusic.blogspot.com), via [opengameart.org](https://opengameart.org) (re-encoded to Opus) | Free to use with this credit, per the artist's notes and OpenGameArt listing |
| whisper.cpp (`whisper-cli`, speech to text for voice search; built by `scripts/whisper.sh`, shipped beside the app with its licence) | `voice/` in the app | Georgi Gerganov and the ggml authors ([ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp)) | MIT |
| Whisper English model (`ggml-small.en.bin`), downloaded on first use, not shipped | `~/.local/share/steamtv/voice/` | OpenAI (Whisper), converted by the whisper.cpp project | MIT |
| sherpa-onnx (`sherpa-onnx-node`, `sherpa-onnx-linux-x64`, with onnxruntime; runs the Claude app's voice; fetched by `scripts/kokoro.sh`, shipped beside the app) | `voice/kokoro/` in the app | Xiaomi Corporation and the k2-fsa authors ([k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)); onnxruntime by Microsoft | Apache-2.0 (sherpa-onnx), MIT (onnxruntime) |
| espeak-ng's data (in the Kokoro model package; spells out words the lexicon lacks) | `~/.local/share/steamtv/voice/kokoro-multi-lang-v1_0/` | The eSpeak NG authors ([espeak-ng/espeak-ng](https://github.com/espeak-ng/espeak-ng)) | GPL-3.0-or-later |
| Kokoro-82M v1.0 (the Claude app's voice, `bm_george`), as packed by sherpa-onnx (`kokoro-multi-lang-v1_0`), downloaded on first use, not shipped | `~/.local/share/steamtv/voice/` | hexgrad ([hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)) | Apache-2.0 |
| Arcade game names, years and parent sets (`arcade-names.json`) | `src/main/library/` | MAME 0289 `-listxml`, the MAME team; rebuilt by `scripts/make-arcade-names.py` | GPL-2.0-or-later (MAME) |
| RetroArch icon (arcade card footers, recoloured white) | `src/renderer/public/fixtures/logos/retroarch.svg` | Simple Icons; the RetroArch logo is libretro's trademark | CC0 1.0 (SVG data) |
| Ryujinx icon (Switch card footers; Ryubing's design) | `src/renderer/public/fixtures/logos/ryujinx.png` | EmuDeck's icon pack ([dragoonDorise/EmuDeck](https://github.com/dragoonDorise/EmuDeck)); the Ryujinx/Ryubing project's mark (its code is MIT) | GPL-3.0 (EmuDeck) |
| RPCS3 icon (PS3 card footers) | `src/renderer/public/fixtures/logos/rpcs3.png` | RPCS3's own icon (`rpcs3.svg` from its AppImage), RPCS3 team | GPL-2.0-only (shipped as a separate image) |
| PCSX2 icon (PS2 card footers) | `src/renderer/public/fixtures/logos/pcsx2.png` | EmuDeck's icon pack; the PCSX2 project's mark (its code is GPL-3.0) | GPL-3.0 (EmuDeck) |
| xemu icon (Xbox card footers) | `src/renderer/public/fixtures/logos/xemu.png` | xemu's own icon (from its Flatpak), the xemu project | GPL-2.0 |
| Xenia icon (Xbox 360 card footers) | `src/renderer/public/fixtures/logos/xenia.png` | EmuDeck's icon pack; the Xenia project's mark (its code is BSD-3-Clause) | GPL-3.0 (EmuDeck) |
| Dolphin icon (GameCube card footers) | `src/renderer/public/fixtures/logos/dolphin.png` | Dolphin's own icon (from its Flatpak), Dolphin Emulator Project; its designer has also released the logo as CC0 | GPL-2.0-or-later |
| PPSSPP icon (PSP card footers) | `src/renderer/public/fixtures/logos/ppsspp.png` | PPSSPP's own icon (from its Flatpak, scaled to 96px), Henrik Rydgård and the PPSSPP project | GPL-2.0-or-later |
| Cemu icon (Wii U card footers) | `src/renderer/public/fixtures/logos/cemu.png` | Cemu's own icon (from its AppImage, scaled to 96px), the Cemu project | MPL-2.0 |
| Flycast icon, and a white copy (Dreamcast card footers) | `src/renderer/public/fixtures/logos/flycast.png`, `flycast-white.png` | EmuDeck's icon pack; the Flycast project's mark (its code is GPL-2.0) | GPL-3.0 (EmuDeck) |
| Battery icons (top bar) | `src/renderer/src/assets/battery/` | Henry Plant, from his alpha-es-de theme for ES-DE | CC0 1.0 |
| UI sounds | `src/renderer/src/assets/sounds/` | alpha-es-de theme for ES-DE | CC0 1.0 |
| ES-DE logo (Apps tile) | `src/renderer/public/fixtures/tiles/esde.webp` | ES-DE (Northwestern Software AB, Leon Styhre) | MIT |
| Controller button icons (welcome tour, Settings → Controller) | `src/renderer/src/assets/buttons/` | alpha-es-de theme for ES-DE | CC0-1.0 |
| IBM Plex Sans (descriptions and help text) | npm `@fontsource/ibm-plex-sans` | IBM | SIL Open Font License 1.1 |
| Marvin Visions Big Bold (headings, tabs, clock and date) | not in this repository; added to Henry's builds from a private folder by `scripts/private-assets.mjs` (cut down to Latin characters, WOFF2) | Atelier Triay Ltd ([readvisions.com](https://www.readvisions.com/marvin)) | Commercial licence held by Henry Plant for pistonTV. **Not** covered by the GPL and not redistributable; builds without it use Tilt Warp and Big Shoulders |
| Tilt Warp (menus and titles) | `src/renderer/src/assets/fonts/` | Andy Clymer (The Tilt Project Authors) | SIL Open Font License 1.1 (`TiltWarp-OFL.txt`) |
| Big Shoulders (clock and date) | `src/renderer/src/assets/fonts/` | Patric King (The Big Shoulders Project Authors) | SIL Open Font License 1.1 (`BigShoulders-OFL.txt`) |
| League Spartan (Slate's Flat type) | `src/renderer/src/assets/fonts/` | Tyler Finck, Micah Rich and Caroline Hadilaksono (The League Spartan Project Authors) | SIL Open Font License 1.1 (`LeagueSpartan-OFL.txt`) |
| Inter (Slate's Glass type) | `src/renderer/src/assets/fonts/` | Rasmus Andersson (The Inter Project Authors) | SIL Open Font License 1.1 (`Inter-OFL.txt`) |
| Readex Pro (Slate's Tonal type) | `src/renderer/src/assets/fonts/` | The Readex Pro Project Authors (Thomas Jockin, Nadine Chahine and others) | SIL Open Font License 1.1 (`ReadexPro-OFL.txt`) |
| Google Sans Flex (one of Slate's fonts) | `src/renderer/src/assets/fonts/`, unmodified | Google LLC (The Google Sans Flex Authors) | SIL Open Font License 1.1 (`GoogleSansFlex-OFL.txt`); "Google", "Google Sans" and "Google Sans Flex" are trademarks of Google LLC (`GoogleSansFlex-TRADEMARKS.md`); no affiliation with or endorsement by Google is implied |
| React, three.js, hls.js, qrcode and other npm dependencies | `package.json` | their authors | MIT / Apache-2.0 / ISC (see each package) |

All the built-in music above (Chris Zabriskie's and the Retro playlist's) is loudness-matched to -16 LUFS (EBU R128) when re-encoded; nothing else about the recordings is changed.


pistonTV ships no streaming-service or app logos. App tiles and their small icons are
downloaded on your own box from SteamGridDB (with your SteamGridDB key, Settings →
Artwork), where the community uploads them; without a key a tile shows the app's name.
Service names are trademarks of their owners; pistonTV is not affiliated with them.
The emulator icons are their projects' marks, shown only to say which emulator runs a game.
