import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { BackdropStyle, CustomBackdrop, DiamondColor, DotWaveColor, DotWaveSpeed, DriftSpeed, HexFieldColor } from '../../shared/types'
import { CustomBackground } from './background/CustomBackground'
import type { HomeData } from '../../shared/types'
import { DriftBackground } from './background/DriftBackground'
import { StarTunnelBackground, type TunnelColors } from './background/StarTunnelBackground'
import { CityRainBackground } from './background/CityRainBackground'
import { useGpuGeneration } from './background/gpuRecovery'
import { useWarmConsoles } from './background/ConsoleSpin'
import { describeElement, registerDiagnostics } from './diagnostics'
import { AuroraBackground } from './background/AuroraBackground'
import { DotWaveBackground } from './background/DotWaveBackground'
import { HexFieldBackground } from './background/HexFieldBackground'
import { DiamondBackground } from './background/DiamondBackground'
import { WavesBackground } from './background/WavesBackground'
import { BACKDROP_CHANGED_EVENT, SeaBackground } from './background/SeaBackground'
import { useBackdropQuality } from './performanceLook'
import { StudioBackdrop } from './background/StudioBackdrop'
import { BACK_EVENT, FAVORITE_EVENT, focus, focusDefault, keepCursorInBar, SETTINGS_EVENT, TAB_EVENT } from './input/focus'
import { play } from './input/sounds'
import { HOME_CHANGED_EVENT } from './screens/Settings'
import { inMore, tabOrder } from './availableTabs'
import { BackgroundMusic } from './components/BackgroundMusic'
import { MediaPlayerHost } from './components/MediaPlayer'
import { MediaDetailsHost } from './components/MediaDetails'
import { MediaTab } from './screens/MediaTab'
import { MusicTab } from './screens/MusicTab'
import { SongMenu } from './music/SongMenu'
import { PlaylistPicker } from './music/PlaylistPicker'
import { LaunchOverlay } from './components/LaunchOverlay'
import { ArtworkDialog } from './components/ArtworkDialog'
import { RepairDialog } from './components/RepairDialog'
import { UpdateDialog } from './components/UpdateDialog'
import { Intro } from './components/Intro'
import { AppSetupDialog } from './components/AppSetupDialog'
import { Onboarding } from './components/Onboarding'
import { FirstRunKeyPrompt } from './components/KeyPrompt'
import { ArtProgress } from './components/ArtProgress'
import { FilesApp } from './components/FilesApp'
import { ClaudeApp } from './components/ClaudeApp'
import { TranslatorApp } from './components/TranslatorApp'
import { BrowserApp } from './components/BrowserApp'
import { TerminalApp } from './components/TerminalApp'
import { EXTRAS } from '../../shared/build'
import { MusicApp } from './components/MusicApp'
import { SearchScreen } from './components/SearchScreen'
import { BugReportDialog } from './components/BugReportDialog'
import { GuideReader } from './components/GuideReader'
import { ControlsGuide } from './components/ControlsGuide'
import { trail } from './trail'
import { GameDialog } from './components/GameDialog'
import { Screensaver } from './components/Screensaver'
import { SleepPrompt } from './components/SleepPrompt'
import { OPEN_SCREEN_EVENT, type Screen } from './components/NavBar'
import { toast, Toast } from './components/Toast'
import { VolumeOsd } from './components/VolumeOsd'
import { Apps } from './screens/Apps'
import { BlankMedia } from './screens/BlankMedia'
import { Home } from './screens/Home'
import { Settings } from './screens/Settings'
import { Library } from './screens/Library'
import { More, pickedFromMore } from './screens/More'
import { STAGE_W, stageHeight } from './stage'
import { setCurrentScreen } from './currentScreen'
import { DialogPanels } from './components/LivingPanels'

/** Recents also reload whenever the window regains focus, e.g. on returning from a game. */
const HOME_REFRESH = 5 * 60 * 1000
/** Shown only when the WebGL background can't run. */
const FALLBACK_BACKGROUND = 'fixtures/background.jpg'

/**
 * The stage (see stage.ts) scaled to fit the window, and centred: a screen wider than
 * 16:9 gets even bars at the sides. A taller one (the Steam Deck's) gets a taller stage.
 */
function useStageFit(): { scale: number; x: number; y: number; height: number } {
  const measure = (): { scale: number; x: number; y: number; height: number } => {
    const height = stageHeight()
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / height)
    return { scale, height, x: Math.round((window.innerWidth - STAGE_W * scale) / 2), y: Math.round((window.innerHeight - height * scale) / 2) }
  }
  const [fit, setFit] = useState(measure)
  useEffect(() => {
    const onResize = (): void => setFit(measure())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return fit
}

export function App() {
  // Every console's shaders built in the background a while after start, so they appear at once.
  useWarmConsoles()
  const fit = useStageFit()
  const [home, setHome] = useState<HomeData | null>(null)
  const [screen, setScreen] = useState<Screen>('home')
  const screenRef = useRef(screen)
  screenRef.current = screen
  setCurrentScreen(screen)
  const [webgl, setWebgl] = useState(true)
  const disableWebgl = useCallback(() => setWebgl(false), [])
  // Null until the setting loads, so the sea doesn't flash up before another backdrop.
  const [backdrop, setBackdrop] = useState<BackdropStyle | null>(null)
  // Home's own backdrop (Settings → Home → Backdrop), or null for the default.
  const [homeBackdrop, setHomeBackdrop] = useState<BackdropStyle | null>(null)
  // Tabs with one of their own (their Customize → Backdrop); the rest show the default.
  const [tabBackdrops, setTabBackdrops] = useState<Partial<Record<string, BackdropStyle>>>({})
  // Backdrops that couldn't run here: the sea stands in for them, wherever they were chosen.
  const [failed, setFailed] = useState<ReadonlySet<BackdropStyle>>(new Set())
  const chosenBackdrop = backdrop && ((screen === 'home' ? homeBackdrop : tabBackdrops[screen]) ?? backdrop)
  const shownBackdrop = chosenBackdrop && failed.has(chosenBackdrop) ? 'sea' : chosenBackdrop
  const [driftSpeed, setDriftSpeed] = useState<DriftSpeed>('gentle')
  const [tunnelColors, setTunnelColors] = useState<TunnelColors>('nebula')
  const [hexFieldColor, setHexFieldColor] = useState<HexFieldColor>('vaportv')
  const [diamondColor, setDiamondColor] = useState<DiamondColor>('pistontv')
  const [dotWave, setDotWave] = useState<{ color: DotWaveColor; speed: DotWaveSpeed }>({ color: 'grey', speed: 'gentle' })
  const [custom, setCustom] = useState<{ items: CustomBackdrop[]; start: string; shuffle: boolean } | null>(null)
  const shownRef = useRef(shownBackdrop)
  shownRef.current = shownBackdrop
  const backdropUnavailable = useCallback(() => {
    const broken = shownRef.current
    if (broken) setFailed((was) => new Set([...was, broken]))
  }, [])

  useEffect(() => {
    const load = (): void => {
      window.steamtv.getBackdrop().then(({ style, homeStyle, tabStyles, driftSpeed, tunnelColors, dotWaveColor, dotWaveSpeed, hexFieldColor, diamondColor, custom }) => {
        setHexFieldColor(hexFieldColor)
        setDiamondColor(diamondColor)
        setTunnelColors(tunnelColors)
        setDotWave((was) => (was.color === dotWaveColor && was.speed === dotWaveSpeed ? was : { color: dotWaveColor, speed: dotWaveSpeed }))
        setCustom(custom)
        setBackdrop(style)
        setHomeBackdrop(homeStyle)
        setTabBackdrops(tabStyles ?? {})
        setDriftSpeed(driftSpeed)
      })
    }
    load()
    window.addEventListener(BACKDROP_CHANGED_EVENT, load)
    return () => window.removeEventListener(BACKDROP_CHANGED_EVENT, load)
  }, [])

  useEffect(() => {
    const load = (): void => {
      // Failing, Home keeps what it showed (it tries again on the next refresh); logged, as "steamtv:" lines are.
      window.steamtv.getHome().then(setHome, (err: unknown) => console.error('steamtv: home:', err))
    }
    load()
    const timer = setInterval(load, HOME_REFRESH)
    window.addEventListener('focus', load)
    window.addEventListener(HOME_CHANGED_EVENT, load)
    const offArt = window.steamtv.onArtUpdated(load)
    // A playlist Claude keeps fresh, made again: Home and Settings' lists follow.
    const offPlaylists = window.steamtv.gamePlaylists.onChanged(() => window.dispatchEvent(new Event(HOME_CHANGED_EVENT)))
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
      window.removeEventListener(HOME_CHANGED_EVENT, load)
      offArt()
      offPlaylists()
    }
  }, [])

  // Y on an app tile (Apps tab or Home) adds it to Favorite Apps or takes it off.
  useEffect(() => {
    const onFavorite = (event: Event): void => {
      const tile = (event as CustomEvent<HTMLElement>).detail
      const id = tile.dataset.appId
      if (!id) return
      const name = tile.getAttribute('aria-label') ?? 'App'
      // Taken off Home, its tile goes: the cursor moves to a neighbour.
      const neighbour = (tile.nextElementSibling ?? tile.previousElementSibling) as HTMLElement | null
      const neighbourId = neighbour?.dataset.appId
      window.steamtv.toggleFavoriteApp(id).then((on) => {
        play(on ? 'favorite' : 'move')
        toast(on ? `Added ${name} to Favorite Apps` : `Removed ${name} from Favorite Apps`)
        window.steamtv.getHome().then((data) => {
          setHome(data)
          requestAnimationFrame(() => {
            if (tile.isConnected) return
            const next = neighbourId && document.querySelector<HTMLElement>(`.app-tile[data-app-id="${neighbourId}"]`)
            if (next) focus(next)
            else focusDefault()
          })
        })
      })
    }
    window.addEventListener(FAVORITE_EVENT, onFavorite)
    return () => window.removeEventListener(FAVORITE_EVENT, onFavorite)
  }, [])

  // Back from any other screen returns Home.
  useEffect(() => {
    const onBack = (): void => {
      // Inside a pane that has its own way back (Settings' categories), B goes there first.
      const backTo = document.activeElement?.closest<HTMLElement>('[data-back-focus]')?.dataset.backFocus
      const target = backTo ? document.querySelector<HTMLElement>(backTo) : null
      if (target) focus(target)
      // From one of More's tabs, back to More (onto its tile); from anywhere else, Home.
      else setScreen((current) => (inMore(current) ? 'more' : 'home'))
    }
    window.addEventListener(BACK_EVENT, onBack)
    return () => window.removeEventListener(BACK_EVENT, onBack)
  }, [])

  // L1/R1 step to the previous or next tab, in the bar's order. Past the rightmost tab
  // they stop on the power button (at the right end) before wrapping round to Settings.
  useEffect(() => {
    const onTab = (event: Event): void => {
      const step = (event as CustomEvent<number>).detail
      const current = screenRef.current
      // Only the tabs on show, in the bar's order then More, so L1/R1 skips empty ones. On one
      // of More's tabs, it steps on from More.
      const order = tabOrder() as Screen[]
      const power = document.getElementById('power-button')
      const onPower = !!power && document.activeElement === power
      const i = onPower ? (step > 0 ? -1 : order.length) : order.indexOf(inMore(current) ? 'more' : current)
      const next = i + step
      if (power && !onPower && (next < 0 || next >= order.length)) {
        focus(power)
        return
      }
      const target = order[(next + order.length) % order.length]
      if (onPower) {
        // Off the power button: the screen's own default focus takes over.
        power.blur()
        if (target === current) focusDefault()
      } else if (document.activeElement?.closest('.nav')) {
        // From the bar, the cursor stays in the bar, on the new tab.
        keepCursorInBar()
      }
      setScreen(target)
    }
    window.addEventListener(TAB_EVENT, onTab)
    return () => window.removeEventListener(TAB_EVENT, onTab)
  }, [])

  // A screen opened by name (the Apps tab's Music tile: the Music tab).
  useEffect(() => {
    const onOpen = (event: Event): void => {
      const target = (event as CustomEvent<Screen>).detail
      // Opened by name (the Music tile) into one of More's tabs: B comes back via More, onto it.
      if (inMore(target)) pickedFromMore(target)
      setScreen(target)
    }
    window.addEventListener(OPEN_SCREEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_SCREEN_EVENT, onOpen)
  }, [])

  // A remote's Menu key: Settings, and from Settings back Home.
  useEffect(() => {
    const onSettings = (): void => {
      // Off whatever has the cursor (the nav bar stays put): the screen's default takes over.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      setScreen((current) => (current === 'settings' ? 'home' : 'settings'))
    }
    window.addEventListener(SETTINGS_EVENT, onSettings)
    return () => window.removeEventListener(SETTINGS_EVENT, onSettings)
  }, [])

  // Cards are keyed by id, so a refresh keeps focus where it was unless the
  // focused card went away.
  useEffect(() => {
    if (home && !document.activeElement?.matches('[data-focusable]')) focusDefault()
  }, [home, screen])

  // After the GPU's reset (waking from sleep), the backdrop starts again on a fresh canvas.
  const gpuGeneration = useGpuGeneration()
  const backdropQuality = useBackdropQuality()

  // Report a problem's snapshot: the screen, what's drawn behind it, and where the cursor is.
  const latest = useRef({ screen, shownBackdrop, webgl, custom: !!custom })
  latest.current = { screen, shownBackdrop, webgl, custom: !!custom }
  // Reports are opened from Settings, so the screens before it say where the trouble was.
  const visited = useRef<string[]>([])
  useEffect(() => {
    visited.current = [...visited.current, `${new Date().toISOString().slice(11, 19)} ${screen}`].slice(-8)
    trail(`screen ${screen}`)
  }, [screen])
  useEffect(
    () =>
      registerDiagnostics('screen', () => ({
        ...latest.current,
        recentScreens: visited.current,
        canvases: document.querySelectorAll('.stage canvas').length,
        focused: describeElement(document.activeElement),
        overlaysOpen: document.querySelectorAll('.dialog-backdrop, [data-focus-trap]').length,
        pageHidden: document.hidden,
        stageScale: document.querySelector<HTMLElement>('.stage')?.style.transform ?? null
      })),
    []
  )

  // Set inline so the URL resolves against the page, not the bundled stylesheet.
  const fallback: CSSProperties = { backgroundImage: `url("${FALLBACK_BACKGROUND}")` }

  return (
    <div className="stage" style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})`, ['--stage-h' as string]: `${fit.height}px` }}>
      {/* Every modal's panel drawn in 3D, as Settings' and the tabs' are. */}
      <DialogPanels />
      {/* Started again when the GPU resets, or Performance changes how they're drawn. */}
      <Fragment key={`${gpuGeneration}:${backdropQuality}`}>
        {shownBackdrop === 'custom' && custom ? (
          // Your own picture or video needs no WebGL.
          <CustomBackground items={custom.items} start={custom.start} shuffle={custom.shuffle} />
        ) : !webgl ? (
          <div className="stage-bg" style={fallback} />
        ) : shownBackdrop === 'cityrain' ? (
          <CityRainBackground onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'dotwave' ? (
          <DotWaveBackground color={dotWave.color} speed={dotWave.speed} onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'hexfield' ? (
          <HexFieldBackground color={hexFieldColor} onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'diamond' ? (
          <DiamondBackground color={diamondColor} onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'aurora' ? (
          <AuroraBackground onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'waves' ? (
          <WavesBackground onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'studio' ? (
          <StudioBackdrop screen={screen} onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'tunnel' ? (
          <StarTunnelBackground colors={tunnelColors} onUnavailable={backdropUnavailable} />
        ) : shownBackdrop === 'drift' ? (
          <DriftBackground speed={driftSpeed} />
        ) : (
          shownBackdrop === 'sea' && <SeaBackground onUnavailable={disableWebgl} />
        )}
      </Fragment>
      <div className="stage-scrim" />
      {screen === 'home' && home && <Home data={home} onNavigate={setScreen} />}
      {screen === 'steam' && home && (
        <Library
          screen="steam"
          load={window.steamtv.getSteamTab}
          onFavorite={window.steamtv.toggleFavorite}
          empty="No Steam games installed."
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'apps' && home && <Apps apps={home.allApps} onNavigate={setScreen} />}
      {screen === 'more' && <More onNavigate={setScreen} />}
      {screen === 'media' && <MediaTab onNavigate={setScreen} />}
      {screen === 'music' && <MusicTab onNavigate={setScreen} />}
      {import.meta.env.DEV && screen === 'blanks' && <BlankMedia onNavigate={setScreen} />}
      {screen === 'switch' && home && (
        <Library
          screen="switch"
          load={window.steamtv.getSwitchTab}
          onFavorite={window.steamtv.toggleFavorite}
          empty="No Switch games found. pistonTV looks in your EmuDeck roms/switch folder."
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'ps3' && home && (
        <Library
          screen="ps3"
          load={window.steamtv.getPs3Tab}
          empty="No PS3 games found. They're read from RPCS3's game folders."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'xbox360' && home && (
        <Library
          screen="xbox360"
          load={window.steamtv.getXbox360Tab}
          empty="No Xbox 360 games found. pistonTV looks in your EmuDeck roms/xbox360/roms folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'xbox' && home && (
        <Library
          screen="xbox"
          load={window.steamtv.getXboxTab}
          empty="No Xbox games found. pistonTV looks in your EmuDeck roms/xbox folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'ps2' && home && (
        <Library
          screen="ps2"
          load={window.steamtv.getPs2Tab}
          empty="No PS2 games found. pistonTV looks in your EmuDeck roms/ps2 folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'gamecube' && home && (
        <Library
          screen="gamecube"
          load={window.steamtv.getGameCubeTab}
          empty="No GameCube games found. pistonTV looks in your EmuDeck roms/gc folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'wii' && home && (
        <Library
          screen="wii"
          load={window.steamtv.getWiiTab}
          empty="No Wii games found. pistonTV looks in your EmuDeck roms/wii folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'dreamcast' && home && (
        <Library
          screen="dreamcast"
          load={window.steamtv.getDreamcastTab}
          empty="No Dreamcast games found. pistonTV looks in your EmuDeck roms/dreamcast folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'saturn' && home && (
        <Library
          screen="saturn"
          load={window.steamtv.getSaturnTab}
          empty="No Saturn games found. pistonTV looks in your EmuDeck roms/saturn folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'n64' && home && (
        <Library
          screen="n64"
          load={window.steamtv.getN64Tab}
          empty="No N64 games found. pistonTV looks in your EmuDeck roms/n64 folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'wiiu' && home && (
        <Library
          screen="wiiu"
          load={window.steamtv.getWiiUTab}
          empty="No Wii U games found. pistonTV looks in your EmuDeck roms/wiiu folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'psx' && home && (
        <Library
          screen="psx"
          load={window.steamtv.getPsxTab}
          empty="No PSX games found. pistonTV looks in your EmuDeck roms/psx folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'psp' && home && (
        <Library
          screen="psp"
          load={window.steamtv.getPspTab}
          empty="No PSP games found. pistonTV looks in your EmuDeck roms/psp folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'nes' && home && (
        <Library
          screen="nes"
          load={window.steamtv.getNesTab}
          empty="No NES games found. pistonTV looks in your EmuDeck roms/nes folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'snes' && home && (
        <Library
          screen="snes"
          load={window.steamtv.getSnesTab}
          empty="No SNES games found. pistonTV looks in your EmuDeck roms/snes folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'genesis' && home && (
        <Library
          screen="genesis"
          load={window.steamtv.getGenesisTab}
          empty="No Genesis games found. pistonTV looks in your EmuDeck roms/genesis folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'sega32x' && home && (
        <Library
          screen="sega32x"
          load={window.steamtv.getSega32xTab}
          empty="No 32X games found. pistonTV looks in your EmuDeck roms/sega32x folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'gb' && home && (
        <Library
          screen="gb"
          load={window.steamtv.getGbTab}
          empty="No Game Boy games found. pistonTV looks in your EmuDeck roms/gb folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'gbc' && home && (
        <Library
          screen="gbc"
          load={window.steamtv.getGbcTab}
          empty="No Game Boy Color games found. pistonTV looks in your EmuDeck roms/gbc folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'psvita' && home && (
        <Library
          screen="psvita"
          load={window.steamtv.getVitaTab}
          empty="No PS Vita games found. pistonTV lists the games installed in Vita3K: install them there in Desktop Mode (File → Install .pkg or .zip)."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'ps4' && home && (
        <Library
          screen="ps4"
          load={window.steamtv.getPs4Tab}
          empty="No PS4 games found. pistonTV looks in your EmuDeck roms/ps4 folder for game folders (each with eboot.bin and sce_sys inside)."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'atari7800' && home && (
        <Library
          screen="atari7800"
          load={window.steamtv.getAtari7800Tab}
          empty="No Atari 7800 games found. pistonTV looks in your EmuDeck roms/atari7800 folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'n3ds' && home && (
        <Library
          screen="n3ds"
          load={window.steamtv.getN3dsTab}
          empty="No Nintendo 3DS games found. pistonTV looks in your EmuDeck roms/n3ds folder for decrypted .3ds, .cci, .cxi and .3dsx files."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'nds' && home && (
        <Library
          screen="nds"
          load={window.steamtv.getNdsTab}
          empty="No Nintendo DS games found. pistonTV looks in your EmuDeck roms/nds folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'jaguar' && home && (
        <Library
          screen="jaguar"
          load={window.steamtv.getJaguarTab}
          empty="No Atari Jaguar games found. pistonTV looks in your EmuDeck roms/atarijaguar folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'mastersystem' && home && (
        <Library
          screen="mastersystem"
          load={window.steamtv.getMasterSystemTab}
          empty="No Master System games found. pistonTV looks in your EmuDeck roms/mastersystem folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'tg16' && home && (
        <Library
          screen="tg16"
          load={window.steamtv.getTg16Tab}
          empty="No TurboGrafx-16 games found. pistonTV looks in your EmuDeck roms/tg16 (HuCards) and roms/tg-cd (CDs) folders."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'pcfx' && home && (
        <Library
          screen="pcfx"
          load={window.steamtv.getPcfxTab}
          empty="No PC-FX games found. pistonTV looks in your EmuDeck roms/pcfx folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'neogeocd' && home && (
        <Library
          screen="neogeocd"
          load={window.steamtv.getNeoGeoCdTab}
          empty="No Neo Geo CD games found. pistonTV looks in your EmuDeck roms/neogeocd folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'segacd' && home && (
        <Library
          screen="segacd"
          load={window.steamtv.getSegaCdTab}
          empty="No Sega CD games found. pistonTV looks in your EmuDeck roms/segacd folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'gamegear' && home && (
        <Library
          screen="gamegear"
          load={window.steamtv.getGameGearTab}
          empty="No Game Gear games found. pistonTV looks in your EmuDeck roms/gamegear folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'lynx' && home && (
        <Library
          screen="lynx"
          load={window.steamtv.getLynxTab}
          empty="No Atari Lynx games found. pistonTV looks in your EmuDeck roms/atarilynx folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'gba' && home && (
        <Library
          screen="gba"
          load={window.steamtv.getGbaTab}
          empty="No Game Boy Advance games found. pistonTV looks in your EmuDeck roms/gba folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'neogeo' && home && (
        <Library
          screen="neogeo"
          load={window.steamtv.getNeoGeoTab}
          empty="No Neo Geo games found. pistonTV looks in your EmuDeck roms/neogeo folder."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'arcade' && home && (
        <Library
          screen="arcade"
          load={window.steamtv.getArcadeTab}
          empty="No arcade games to show. pistonTV looks in your EmuDeck roms folders (model2, model3, atomiswave, naomi, naomi2, cps and arcade), and shows the systems switched on in the tab's Customize."
          onFavorite={window.steamtv.toggleFavorite}
          logos={home.platformLogos}
          onNavigate={setScreen}
        />
      )}
      {screen === 'settings' && <Settings onNavigate={setScreen} />}
      <FilesApp />
      <ClaudeApp />
      <BrowserApp />
      <TerminalApp />
      {EXTRAS && <TranslatorApp />}
      <MusicApp />
      <SongMenu />
      <PlaylistPicker />
      <SearchScreen apps={home?.allApps ?? []} logos={home?.platformLogos ?? {}} />
      <LaunchOverlay />
      <SleepPrompt />
      <ArtworkDialog />
      <GameDialog />
      <UpdateDialog />
      <RepairDialog />
      <BugReportDialog />
      <GuideReader />
      <AppSetupDialog apps={home?.allApps ?? []} />
      <Onboarding />
      <FirstRunKeyPrompt />
      <Screensaver />
      <BackgroundMusic />
      <MediaPlayerHost />
      <MediaDetailsHost />
      <Intro />
      <VolumeOsd />
      <ArtProgress />
      <Toast />
      <ControlsGuide />
    </div>
  )
}
