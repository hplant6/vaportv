import { useEffect, useState } from 'react'
import { PERFORMANCE_KEYS, presetFor, PRESETS, TIERS, type BackdropQuality, type PanelEffects, type PerformanceTier, type PerformanceValues } from '../../../shared/performance'
import type { ConsoleBackdropQuality, VisualizerPower } from '../../../shared/types'
import { BACKDROP_CHANGED_EVENT } from '../background/SeaBackground'
import { VISUALIZER_POWERS } from '../music/choices'
import { SelectRow } from '../music/LookOptions'
import { PERFORMANCE_CHANGED_EVENT } from '../performanceLook'
import { RowSelect } from './RowSelect'
import { ToggleRow } from './ToggleRow'

// Settings → Performance, after a game's graphics settings: a preset made for a fast, average or
// slow computer at the top, setting every control under it; change one by hand and it's Custom.
// pistonTV picked the preset for this machine on its first run, and marks it Recommended.

const TIER_NAMES: Record<PerformanceTier, { name: string; detail: string }> = {
  fast: { name: 'Fast computer', detail: 'Everything at its best: a gaming PC with its own graphics card' },
  average: { name: 'Average computer', detail: 'Backdrops at 1080p, consoles a little softer: a Steam Deck, a mini PC' },
  slow: { name: 'Slow computer', detail: 'Lighter backdrops, flat panels, consoles still: older or low-power machines' }
}

const BACKDROP_QUALITIES: { id: BackdropQuality; name: string }[] = [
  { id: 'full', name: 'Full' },
  { id: 'balanced', name: '1080p' },
  { id: 'light', name: '720p, 30 fps' }
]
const PANEL_EFFECTS: { id: PanelEffects; name: string }[] = [
  { id: 'full', name: 'Full' },
  { id: 'simple', name: 'Simple' }
]
const CONSOLE_QUALITIES: { id: ConsoleBackdropQuality; name: string }[] = [
  { id: 'high', name: 'High' },
  { id: 'medium', name: 'Medium' },
  { id: 'low', name: 'Low' }
]

/** What a change needs redrawn: backdrops and panels read Performance's look; the consoles read the backdrop settings. */
function announce(keys: (keyof PerformanceValues)[]): void {
  if (keys.some((k) => k === 'backdropQuality' || k === 'panelEffects')) window.dispatchEvent(new Event(PERFORMANCE_CHANGED_EVENT))
  if (keys.some((k) => k === 'consoleBackdropQuality' || k === 'spinningConsoles' || k === 'studioMotion')) window.dispatchEvent(new Event(BACKDROP_CHANGED_EVENT))
}

export function PerformanceSettings() {
  const [values, setValues] = useState<PerformanceValues | null>(null)
  const [recommended, setRecommended] = useState<PerformanceTier | null>(null)
  useEffect(() => {
    window.steamtv.getSettings().then((s) => {
      setValues({
        backdropQuality: s.backdropQuality,
        panelEffects: s.panelEffects,
        consoleBackdropQuality: s.consoleBackdropQuality,
        musicVisualizerPower: s.musicVisualizerPower,
        spinningConsoles: s.spinningConsoles,
        studioMotion: s.studioMotion
      })
      setRecommended(s.performanceDetected)
    })
  }, [])
  if (!values) return null
  const preset = presetFor(values)

  const choosePreset = (tier: PerformanceTier): void => {
    if (preset === tier) return
    const changed = PERFORMANCE_KEYS.filter((k) => values[k] !== PRESETS[tier][k])
    setValues({ ...PRESETS[tier] })
    window.steamtv.setPerformancePreset(tier).then(() => announce(changed))
  }
  const set = <K extends keyof PerformanceValues>(key: K, value: PerformanceValues[K], save: () => Promise<void>): void => {
    if (values[key] === value) return
    setValues({ ...values, [key]: value })
    save().then(() => announce([key]))
  }

  return (
    <>
      <div className="settings-group">
        <h3 className="settings-heading display">Made for</h3>
        <p className="settings-help">
          Sets everything below at once, like a game’s graphics settings. Change any one of them and it’s Custom.
          {recommended && ` pistonTV picked ${TIER_NAMES[recommended].name} for this machine.`}
        </p>
        <div className="setting-list" data-focus-memory="settings-performance-preset">
          {TIERS.map((tier) => (
            <button
              key={tier}
              className={`setting-row${preset === tier ? ' on' : ''}`}
              tabIndex={-1}
              role="radio"
              aria-checked={preset === tier}
              aria-label={TIER_NAMES[tier].name}
              data-focusable=""
              data-select-sound="move"
              onClick={() => choosePreset(tier)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">{TIER_NAMES[tier].name}</span>
              {recommended === tier && <span className="setting-badge">Recommended</span>}
              <span className="setting-detail">{TIER_NAMES[tier].detail}</span>
            </button>
          ))}
          {preset === 'custom' && (
            <div className="setting-row on custom-preset" aria-current="true">
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">Custom</span>
              <span className="setting-detail">Your own mix, below: pick one above to go back to it</span>
            </div>
          )}
        </div>
      </div>

      <div className="settings-group">
        <h3 className="settings-heading display">Settings</h3>
        <div className="setting-list" data-focus-memory="settings-performance">
          <SelectRow name="Backdrop quality" detail="The live backdrops: Full draws a 4K screen at 4K where it can">
            <RowSelect
              id="performance-backdrop"
              label="Quality"
              value={values.backdropQuality}
              options={BACKDROP_QUALITIES}
              onPick={(q) => set('backdropQuality', q, () => window.steamtv.setBackdropQuality(q))}
            />
          </SelectRow>
          <SelectRow name="Panel effects" detail="Full: lit 3D panels and frosted glass. Simple: flat panels">
            <RowSelect
              id="performance-panels"
              label="Effects"
              value={values.panelEffects}
              options={PANEL_EFFECTS}
              onPick={(e) => set('panelEffects', e, () => window.steamtv.setPanelEffects(e))}
            />
          </SelectRow>
          <SelectRow name="Consoles sharpness" detail="The Consoles screensaver: Medium draws at 1080p, Low also at 30 fps">
            <RowSelect
              id="performance-consoles"
              label="Sharpness"
              value={values.consoleBackdropQuality}
              options={CONSOLE_QUALITIES}
              onPick={(q) => set('consoleBackdropQuality', q, () => window.steamtv.setConsoleBackdropQuality(q))}
            />
          </SelectRow>
          <SelectRow name="Visualizer" detail="Now playing’s visualizer: Slow is half the resolution, at 30 fps">
            <RowSelect<VisualizerPower>
              id="performance-visualizer"
              label="Visualizer"
              value={values.musicVisualizerPower}
              options={VISUALIZER_POWERS}
              onPick={(p) => set('musicVisualizerPower', p, () => window.steamtv.setMusicVisualizerPower(p))}
            />
          </SelectRow>
          <ToggleRow
            label="Spinning consoles"
            detail={values.spinningConsoles ? 'Each console’s tab shows it turning' : 'Off: just the console’s logo'}
            on={values.spinningConsoles}
            onToggle={() => set('spinningConsoles', !values.spinningConsoles, () => window.steamtv.setSpinningConsoles(!values.spinningConsoles))}
          />
          <ToggleRow
            label="Studio motion"
            detail={values.studioMotion ? 'The Studio backdrop’s camera follows your scrolling, and dust drifts in its light' : 'Off: the Studio backdrop holds still'}
            on={values.studioMotion}
            onToggle={() => set('studioMotion', !values.studioMotion, () => window.steamtv.setStudioMotion(!values.studioMotion))}
          />
        </div>
      </div>
    </>
  )
}
