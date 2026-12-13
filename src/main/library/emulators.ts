import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LayoutTab } from '../../shared/types'
import type { Config } from '../config'
import { romRoot } from './emudeck'

// Where each console tab's emulator is (EmuDeck's places unless set in config), and
// whether it's there: a tab whose emulator isn't installed is left out of the nav.

export const ryujinxPath = (config: Config): string =>
  config.ryujinx ?? join(homedir(), 'Applications', 'publish', 'Ryujinx.sh')

export const rpcs3Path = (config: Config): string => config.rpcs3 ?? join(homedir(), 'Applications', 'rpcs3.AppImage')
export const pcsx2Path = (config: Config): string => config.pcsx2 ?? join(homedir(), 'Applications', 'pcsx2-Qt.AppImage')
export const cemuPath = (config: Config): string => config.cemu ?? join(homedir(), 'Applications', 'Cemu.AppImage')
export const duckstationPath = (config: Config): string => config.duckstation ?? join(homedir(), 'Applications', 'DuckStation.AppImage')

/** ShadPS4 (PS4): set in config, else the AppImage EmuDeck installs (its Qt build, under either name it has used). */
export function shadps4Path(config: Config): string {
  if (config.shadps4) return config.shadps4
  const candidates = ['Shadps4-qt.AppImage', 'shadps4-qt.AppImage', 'Shadps4.AppImage', 'shadps4.AppImage'].map((name) => join(homedir(), 'Applications', name))
  return candidates.find((path) => existsSync(path)) ?? candidates[0]
}

/** Vita3K (PS Vita): set in config, else where EmuDeck unpacks it (~/Applications/Vita3K/Vita3K), else an AppImage. */
export function vita3kPath(config: Config): string {
  if (config.vita3k) return config.vita3k
  const candidates = [join(homedir(), 'Applications', 'Vita3K', 'Vita3K'), join(homedir(), 'Applications', 'Vita3K.AppImage'), join(homedir(), 'Applications', 'Vita3K-x86_64.AppImage')]
  return candidates.find((path) => existsSync(path)) ?? candidates[0]
}

export const xeniaPath = (config: Config): string => config.xenia ?? join(romRoot(config), 'xbox360', 'xenia_canary.exe')

// Same as recents.ts's steamRoot; repeated so this module stays free of the tab modules.
export const steamDir = (config: Config): string =>
  config.steamRoot ?? process.env.STEAMTV_STEAM_ROOT ?? join(homedir(), '.local', 'share', 'Steam')

export const protonPath = (config: Config): string =>
  config.proton ?? join(steamDir(config), 'steamapps', 'common', 'Proton - Experimental', 'proton')

/** Model 2 Emulator's Windows exe: set in config, else the one EmuDeck unpacks into roms/model2 (multi-CPU build first). */
export function model2Path(config: Config): string {
  if (config.model2) return config.model2
  const dir = join(romRoot(config), 'model2')
  const names = ['emulator_multicpu.exe', 'EMULATOR_MULTICPU.EXE', 'emulator.exe', 'EMULATOR.EXE']
  return names.map((name) => join(dir, name)).find((path) => existsSync(path)) ?? join(dir, names[0])
}

export const model2Installed = (config: Config): boolean => existsSync(model2Path(config)) && existsSync(protonPath(config))

export const DOLPHIN = ['flatpak', 'run', 'org.DolphinEmu.dolphin-emu']
export const XEMU = ['flatpak', 'run', 'app.xemu.xemu']
export const RETROARCH = ['flatpak', 'run', 'org.libretro.RetroArch']
export const SUPERMODEL = ['flatpak', 'run', 'com.supermodel3.Supermodel']
export const MELONDS = ['flatpak', 'run', 'net.kuribo64.melonDS']
export const PPSSPP = ['flatpak', 'run', 'org.ppsspp.PPSSPP']
export const CORES = join(homedir(), '.var', 'app', 'org.libretro.RetroArch', 'config', 'retroarch', 'cores')
export const FLYCAST_CORE = join(CORES, 'flycast_libretro.so')
export const MUPEN64_CORE = join(CORES, 'mupen64plus_next_libretro.so')
export const KRONOS_CORE = join(CORES, 'kronos_libretro.so')
export const MESEN_CORE = join(CORES, 'mesen_libretro.so')
export const SNES9X_CORE = join(CORES, 'snes9x_libretro.so')
export const GENESIS_PLUS_GX_CORE = join(CORES, 'genesis_plus_gx_libretro.so')
export const NEOCD_CORE = join(CORES, 'neocd_libretro.so')
export const PCFX_CORE = join(CORES, 'mednafen_pcfx_libretro.so')
export const PICODRIVE_CORE = join(CORES, 'picodrive_libretro.so')
/** RetroArch cores for the Atari Lynx tab, best first (Handy is EmuDeck's; Beetle Lynx too). */
export const LYNX_CORES = ['handy', 'mednafen_lynx'].map((core) => join(CORES, `${core}_libretro.so`))

/** The Lynx tab's core: set in config, else the first of LYNX_CORES installed. */
export function lynxCoreFile(config: Config): string {
  return config.lynxCore ?? LYNX_CORES.find((file) => existsSync(file)) ?? LYNX_CORES[0]
}

/** RetroArch cores for the TurboGrafx-16 tab, best first (Beetle PCE, else Beetle PCE Fast). */
export const PCE_CORES = ['mednafen_pce', 'mednafen_pce_fast'].map((core) => join(CORES, `${core}_libretro.so`))

/** The TurboGrafx-16 tab's core: set in config, else the first of PCE_CORES installed. */
export function pceCoreFile(config: Config): string {
  return config.pceCore ?? PCE_CORES.find((file) => existsSync(file)) ?? PCE_CORES[0]
}

export const VIRTUALJAGUAR_CORE = join(CORES, 'virtualjaguar_libretro.so')

/** BigPEmu (Atari Jaguar), if installed: set in config, else where EmuDeck unpacks its Linux build. */
export function jaguarEmulator(config: Config): string | undefined {
  if (config.bigpemu) return config.bigpemu
  return ['bigpemu', 'BigPEmu'].map((name) => join(homedir(), 'Applications', 'BigPEmu', name)).find((path) => existsSync(path))
}

export const PROSYSTEM_CORE = join(CORES, 'prosystem_libretro.so')
export const MGBA_CORE = join(CORES, 'mgba_libretro.so')
/** RetroArch cores for the Game Boy tab, best first (EmuDeck installs Gambatte; SameBoy and mGBA run both models too). */
export const GAMEBOY_CORES = ['gambatte', 'sameboy', 'mgba'].map((core) => join(CORES, `${core}_libretro.so`))

/** The Game Boy tab's core: set in config, else the first of GAMEBOY_CORES installed. */
export function gameBoyCoreFile(config: Config): string {
  return config.gameboyCore ?? GAMEBOY_CORES.find((file) => existsSync(file)) ?? GAMEBOY_CORES[0]
}

/** The RetroArch cores the Arcade tab uses by default, by board family. */
export type ArcadeCore = 'flycast' | 'fbneo' | 'mame'

/** A RetroArch core's file, by its name (`mame2003_plus` → cores/mame2003_plus_libretro.so). */
export function arcadeCoreFile(config: Config, core: string): string {
  const configured = config.arcadeCores?.[core as ArcadeCore] ?? (core === 'flycast' ? config.flycastCore : undefined)
  return configured ?? join(CORES, `${core}_libretro.so`)
}

/** A Flatpak app installed for this user or system-wide. */
export function flatpakInstalled(id: string): boolean {
  return [join(homedir(), '.local', 'share', 'flatpak', 'app', id), join('/var/lib/flatpak/app', id)].some((dir) => existsSync(dir))
}

export const supermodelInstalled = (config: Config): boolean => canRun(config.supermodel ?? SUPERMODEL)

/**
 * The 3DS emulator: set in config, else Azahar as EmuDeck installs it (an AppImage in ~/Applications), else
 * the Lime3DS or Citra it replaced, AppImage or Flatpak; Azahar's AppImage path if none is found.
 */
export function n3dsEmulator(config: Config): string[] {
  if (config.azahar) return config.azahar
  const apps = ['azahar.AppImage', 'Azahar.AppImage', 'azahar-qt.AppImage', 'lime3ds.AppImage', 'lime3ds-gui.AppImage', 'citra-qt.AppImage'].map((name) => join(homedir(), 'Applications', name))
  const appImage = apps.find((path) => existsSync(path))
  if (appImage) return [appImage]
  const flatpak = ['org.azahar_emu.Azahar', 'io.github.lime3ds.Lime3DS', 'org.citra_emu.citra'].find((id) => flatpakInstalled(id))
  return flatpak ? ['flatpak', 'run', flatpak] : [apps[0]]
}

/** Whether a command would start: a `flatpak run <id>` needs the app installed; a path needs to exist. */
function canRun(command: string[]): boolean {
  if (command[0] === 'flatpak') {
    const id = command[command.indexOf('run') + 1]
    return !!id && flatpakInstalled(id)
  }
  // A bare name is looked up on PATH at launch; trust it.
  return !command[0].includes('/') || existsSync(command[0])
}

/** Whether the emulator a console tab launches is installed (Steam's tab: whether Steam is). */
export function emulatorInstalled(config: Config, tab: Exclude<LayoutTab, 'steam' | 'media' | 'music'>): boolean {
  switch (tab) {
    case 'switch':
      return existsSync(ryujinxPath(config))
    case 'ps3':
      return existsSync(rpcs3Path(config))
    case 'ps2':
      return existsSync(pcsx2Path(config))
    case 'ps4':
      return existsSync(shadps4Path(config))
    case 'psvita':
      return existsSync(vita3kPath(config))
    case 'psx':
      return existsSync(duckstationPath(config))
    case 'psp':
      return canRun(config.ppsspp ?? PPSSPP)
    case 'xbox':
      return canRun(config.xemu ?? XEMU)
    case 'xbox360':
      return existsSync(xeniaPath(config)) && existsSync(protonPath(config))
    case 'gamecube':
    case 'wii':
      return canRun(config.dolphin ?? DOLPHIN)
    case 'wiiu':
      return existsSync(cemuPath(config))
    case 'dreamcast':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.flycastCore ?? FLYCAST_CORE)
    case 'n64':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.mupen64Core ?? MUPEN64_CORE)
    case 'saturn':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.kronosCore ?? KRONOS_CORE)
    case 'nes':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.mesenCore ?? MESEN_CORE)
    case 'snes':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.snes9xCore ?? SNES9X_CORE)
    case 'genesis':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.genesisPlusGxCore ?? GENESIS_PLUS_GX_CORE)
    case 'sega32x':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.picodriveCore ?? PICODRIVE_CORE)
    case 'tg16':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(pceCoreFile(config))
    case 'mastersystem':
    case 'segacd':
    case 'gamegear':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.genesisPlusGxCore ?? GENESIS_PLUS_GX_CORE)
    case 'n3ds':
      return canRun(n3dsEmulator(config))
    case 'jaguar':
      return !!jaguarEmulator(config) || (canRun(config.retroarch ?? RETROARCH) && existsSync(config.virtualJaguarCore ?? VIRTUALJAGUAR_CORE))
    case 'atari7800':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.prosystemCore ?? PROSYSTEM_CORE)
    case 'nds':
      return canRun(config.melonds ?? MELONDS)
    case 'lynx':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(lynxCoreFile(config))
    case 'gba':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.mgbaCore ?? MGBA_CORE)
    case 'gb':
    case 'gbc':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(gameBoyCoreFile(config))
    case 'pcfx':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.pcfxCore ?? PCFX_CORE)
    case 'neogeocd':
      return canRun(config.retroarch ?? RETROARCH) && existsSync(config.neocdCore ?? NEOCD_CORE)
    case 'neogeo':
      return canRun(config.retroarch ?? RETROARCH) && (['fbneo', 'mame'] as const).some((core) => existsSync(arcadeCoreFile(config, core)))
    case 'arcade':
      return (
        (canRun(config.retroarch ?? RETROARCH) && (['flycast', 'fbneo', 'mame'] as const).some((core) => existsSync(arcadeCoreFile(config, core)))) ||
        model2Installed(config) ||
        supermodelInstalled(config)
      )
  }
}
