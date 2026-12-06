# Emulators

Play your console games from pistonTV's tabs: how pistonTV finds the games and the emulators, and what each tab needs.

## How it works

pistonTV doesn't emulate anything itself. It finds the emulators and games that [EmuDeck](https://www.emudeck.com/) sets up, shows each console as a tab, and opens a game in the right emulator when you press A.

A console's tab appears once two things are there:

1. **Its emulator**, installed where EmuDeck puts it.
2. **Its games**, in that console's folder.

If either is missing, the tab stays hidden. Nothing breaks.

## 1. Install EmuDeck

1. Switch to **Desktop Mode** (Steam button → Power → Switch to Desktop).
2. Download EmuDeck from [emudeck.com](https://www.emudeck.com/) and run it.
3. Choose where your games go (the box itself, or an SD card or drive), and pick the emulators you want. **Easy Mode** installs everything pistonTV uses.

EmuDeck creates an **Emulation/roms** folder with a folder for each console inside. pistonTV reads EmuDeck's settings to find it, wherever you put it. Without EmuDeck's settings it looks for an Emulation/roms folder in your home folder, then on each drive.

You don't need EmuDeck's Steam ROM Manager or ES-DE for pistonTV, though they don't get in the way.

## 2. Add your games

Copy each game into its console's folder under **Emulation/roms**. You can copy from another computer over the network, or from a USB drive with the **Files** app in pistonTV's Apps tab (A on a file, then **Copy**, then **Paste** in the folder).

New games show up the next time you open their tab, or when you come back to pistonTV from a game.

| Tab | Folder | Emulator | Files |
|---|---|---|---|
| Switch | switch | Ryujinx | .nsp, .nsz, .xci, .xcz |
| PS3 | (in RPCS3) | RPCS3 | installed games and disc folders |
| PS4 | ps4 | ShadPS4 | game folders (eboot.bin and sce_sys inside) |
| Xbox | xbox | xemu | .iso |
| Xbox 360 | xbox360/roms | Xenia | .iso, .xex, .zar |
| PS2 | ps2 | PCSX2 | .iso, .chd, .cso, .zso, .gz, .cue, .bin |
| PSX | psx | DuckStation | .cue, .ccd, .chd, .pbp, .ecm |
| PSP | psp | PPSSPP | .iso, .cso, .chd, .pbp |
| PS Vita | (in Vita3K) | Vita3K | games installed in Vita3K (.pkg or .zip, from Desktop Mode) |
| GameCube | gc | Dolphin | .rvz, .iso, .gcm, .gcz, .ciso, .wia |
| Wii | wii | Dolphin | .rvz, .wbfs, .iso, .wia, .gcz, .ciso |
| Wii U | wiiu | Cemu | game folders (with a .rpx inside) |
| Dreamcast | dreamcast | RetroArch (Flycast) | .gdi, .cue, .chd, .cdi |
| Saturn | saturn | RetroArch (Kronos) | .cue, .chd, .ccd, .zip |
| N64 | n64 | RetroArch (Mupen64Plus-Next) | .z64, .n64, .v64, .zip, .7z |
| NES | nes | RetroArch (Mesen) | .nes, .fds, .unf, .zip, .7z |
| SNES | snes | RetroArch (Snes9x) | .sfc, .smc, .fig, .swc, .bs, .zip, .7z |
| Master System | mastersystem | RetroArch (Genesis Plus GX) | .sms, .zip, .7z |
| Genesis | genesis | RetroArch (Genesis Plus GX) | .md, .gen, .smd, .bin, .zip, .7z |
| 32X | sega32x | RetroArch (PicoDrive) | .32x, .bin, .zip, .7z |
| Sega CD | segacd | RetroArch (Genesis Plus GX; needs bios_CD_U.bin / _E / _J in RetroArch's system folder) | .chd, .cue, .iso |
| TurboGrafx-16 | tg16 (HuCards), tg-cd (CDs) | RetroArch (Beetle PCE, else Beetle PCE Fast; CDs need syscard3.pce in RetroArch's system folder) | .pce, .sgx, .zip, .7z; .chd, .cue, .ccd |
| Atari 7800 | atari7800 | RetroArch (ProSystem) | .a78, .bin, .zip, .7z |
| Atari Jaguar | atarijaguar | BigPEmu (else RetroArch's Virtual Jaguar) | .j64, .jag, .rom, .abs, .cof, .bin, .zip |
| Game Boy | gb | RetroArch (Gambatte, else SameBoy or mGBA) | .gb, .gbc, .sgb, .zip, .7z |
| Game Boy Color | gbc | RetroArch (Gambatte, else SameBoy or mGBA) | .gbc, .gb, .zip, .7z |
| Game Boy Advance | gba | RetroArch (mGBA) | .gba, .zip, .7z |
| Nintendo DS | nds | melonDS | .nds, .dsi, .zip, .7z |
| Nintendo 3DS | n3ds | Azahar (else Lime3DS or Citra) | decrypted .3ds, .cci, .cxi, .3dsx (install .cia files in Azahar) |
| Game Gear | gamegear | RetroArch (Genesis Plus GX) | .gg, .zip, .7z |
| Atari Lynx | atarilynx | RetroArch (Handy, else Beetle Lynx; both need lynxboot.img in RetroArch's system folder) | .lnx, .lyx, .o, .zip, .7z |
| Neo Geo | neogeo | RetroArch (FinalBurn Neo, MAME) | .zip, .7z |
| Arcade | atomiswave, naomi, naomigd, naomi2, cps, cps1–3, arcade, mame, fbneo | RetroArch (Flycast, FinalBurn Neo, MAME) | .zip, .7z |
| Arcade: Sega Model 2 | model2 (or model2/roms) | Model 2 Emulator, under Proton | .zip |
| Arcade: Sega Model 3 | model3 | Supermodel | .zip |

On a TV, this table is easier to read on your phone: scan the QR code beside this guide.

## Console notes

**Switch.** Ryujinx needs your own console's keys and firmware before games start. Put them in through Ryujinx in Desktop Mode (EmuDeck's guide explains where they go). A game can be a single file, or a folder holding the game with its updates and DLC.

**PS3.** pistonTV lists the games RPCS3 already knows about: games installed into RPCS3 (from .pkg files), and disc games in RPCS3's games folder. Install and add them in RPCS3 in Desktop Mode, along with the PS3 firmware.

**Xbox.** xemu needs the Xbox BIOS and hard-drive image; EmuDeck sets these up once you add the files it asks for. Keep each game in a folder of its own: pistonTV names games after their folders.

**Xbox 360.** Xenia is a Windows program, so pistonTV runs it through Proton. Install **Proton Experimental** from Steam's library (Tools) if the tab doesn't appear.

**PS2, PSX and Saturn.** PS2 and PSX games need their console's BIOS files in EmuDeck's bios folder. For Saturn, Kronos needs the Saturn BIOS too.

**Games on several discs.** Keep all of a game's discs in one folder named after the game. pistonTV shows it once and hands the emulator the whole set, so you can change discs from the emulator's menu.

**Arcade.** pistonTV names arcade games from MAME's list, so keep the original set names (sf2.zip, not Street Fighter II.zip). Each board family opens in the RetroArch core that suits it; press **Start** on a game, then **Change emulator**, to choose a different one. The Arcade tab lists each board on its own under **Systems** (Atomiswave, NAOMI, NAOMI 2, CPS1, CPS2, CPS3 and MAME), and Capcom's games are sorted by the board they ran on, whatever folder they're in. Neo Geo sets go in the neogeo folder and get a tab of their own.

## Playing

- **A** starts the game.
- **Hold Select and Start** for a second to close the emulator and come back to pistonTV.
- Your progress saves the way the emulator saves it: in-game saves always work, and most emulators also have save states in their own menus.

## Game options

Press **Start** on a console game for its options:

- **Playlists:** add it to a playlist or take it out.
- **Change name:** rename it, if the file name reads badly.
- **Change emulator:** open it in a different emulator or RetroArch core, where there's more than one installed.
- **Change artwork:** pick its cover from SteamGridDB, RetroArch's box art, or a web image search.
- **Delete files:** remove it from the drive. Press A twice; it can't be undone.

## Covers

pistonTV finds covers on its own: from RetroArch's thumbnail collection, and from [SteamGridDB](https://www.steamgriddb.com/) once you add a free SteamGridDB key in **Settings → Artwork**. A game without a cover shows its name until it has one.

## Finding your games

Each console's tab has a list down the left: **All games**, **Recents**, **Favorites** and your playlists, with **Sort by** at the top and **L2** to hide the list. **Y** on a game makes it a favourite and **X** puts it in a playlist. The **Arcade** tab also lists each board under **Systems**; hide any you don't want in the tab's **Customize**. Neo Geo games have a tab of their own. See [Finding and organising your games](games.md) for all of it.

## Arranging the tabs

With many consoles, the top bar fills up: past Home and nine more, the rest go on the **More** screen (the last tab in the bar), as tiles with room for any number. Rest on a tile and its console turns; B from a console you opened there takes you back to More. In **Settings → Tabs** you can choose which tabs sit in the **Top bar** and which go in **More**, put them in any order, or move the ones you don't use to **Off**. Each console's tab sets out its own lists in **Customize**, at the bottom of its list. See [Finding and organising your games](games.md).

## If something's wrong

- **A tab doesn't appear:** check that the emulator is installed (open it once in Desktop Mode) and that its folder has at least one game in a format from the table above. If both are there, it may be on the **More** screen, or under **Off** in **Settings → Tabs**.
- **A game is missing:** check its file type against the table. Files in an unusual format, or still compressed in a way the emulator can't open, are skipped.
- **A game opens to a black screen or an error:** open the same game in the emulator in Desktop Mode. If it fails there too, the emulator needs setting up (BIOS, firmware or keys). If it only fails from pistonTV, use **Settings → Help → Report a problem**.
