import { useEffect, useState } from 'react'
import type { CoverMotion, VisualizerLook } from '../../../shared/types'
import { RowSelect } from '../components/RowSelect'
import { ToggleRow } from '../components/ToggleRow'
import { COVER_MOTIONS, VISUALIZERS } from './choices'

/** A switch on the Music tab's Customize → Look (sleeves, hidden albums). */
export interface LookSwitch {
  id: string
  label: string
  detail?: string
  on: boolean
  onToggle: () => void
}

/**
 * The Music tab's Customize → Look, in two groups: Albums (the cards' switches: plastic sleeves,
 * hidden albums shown) and Now playing (the visualizer and how much the cover moves, as
 * drop-downs; Now playing's gear has them too). How hard the visualizer works is Settings →
 * Performance.
 */
export function LookOptions({ switches }: { switches: LookSwitch[] }) {
  const [look, setLook] = useState<{ visualizer: VisualizerLook; motion: CoverMotion } | null>(null)
  useEffect(() => {
    window.steamtv.getSettings().then((s) => setLook({ visualizer: s.musicVisualizer, motion: s.musicCoverMotion }))
  }, [])
  return (
    <>
      <div className="settings-group">
        <h3 className="settings-heading display">Albums</h3>
        {switches.map((s) => (
          <ToggleRow key={s.id} label={s.label} detail={s.detail} on={s.on} onToggle={s.onToggle} />
        ))}
      </div>
      {look && (
        <div className="settings-group">
          <h3 className="settings-heading display">Now playing</h3>
          <SelectRow name="Visualizer">
            <RowSelect
              id="customize-visualizer"
              label="Visualizer"
              value={look.visualizer}
              options={VISUALIZERS}
              onPick={(visualizer) => {
                setLook({ ...look, visualizer })
                void window.steamtv.setMusicVisualizer(visualizer)
              }}
            />
          </SelectRow>
          <SelectRow name="Album movement">
            <RowSelect
              id="customize-cover-motion"
              label="Movement"
              value={look.motion}
              options={COVER_MOTIONS}
              onPick={(motion) => {
                setLook({ ...look, motion })
                void window.steamtv.setMusicCoverMotion(motion)
              }}
            />
          </SelectRow>
        </div>
      )}
    </>
  )
}

/** A row that's just a name and a drop-down at its end. */
export function SelectRow({ name, detail, children }: { name: string; detail?: string; children: React.ReactNode }) {
  return (
    <div className="setting-row select-row">
      <span className="select-row-text">
        <span className="setting-name display">{name}</span>
        {detail && <span className="setting-detail">{detail}</span>}
      </span>
      {children}
    </div>
  )
}
