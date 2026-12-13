import { useCallback, useEffect, useState } from 'react'
import type { ConsoleStatus } from '../../../shared/types'
import { refreshTabs } from '../availableTabs'
import { FilePicker } from './FilePicker'
import { OverStage } from './GooglePhotos'
import { KeyHelp } from './KeyHelp'
import { toast } from './Toast'

// Your consoles (Henry 2026-12-13): the games folder pistonTV reads (EmuDeck's, one found, or one chosen), each
// console found in it and whether its emulator's there, and, without EmuDeck, how to get it. In first-run setup
// (Onboarding's Consoles slide) and Settings → Consoles.

/** Fired when the games folder changes, so whatever shows it asks again. */
export const CONSOLES_CHANGED_EVENT = 'steamtv:consoles-changed'

const EMUDECK_URL = 'https://www.emudeck.com'
const EMUDECK_STEPS = [
  'In Desktop Mode (Steam menu → Power), get EmuDeck from emudeck.com',
  'Run it: it installs the emulators and makes the Emulation/roms folders',
  'Copy your games into them (roms/psx, roms/snes…), then come back'
]

const plural = (n: number, one: string): string => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

/** The consoles ready to play, for a badge ("12 consoles ready"); none, null. */
export function consolesReady(status: ConsoleStatus | null): string | null {
  const ready = status?.systems.filter((s) => s.ready).length ?? 0
  return ready ? `${plural(ready, 'console')} ready` : null
}

/** The status, asked again whenever the folder changes. */
export function useConsoleStatus(): ConsoleStatus | null {
  const [status, setStatus] = useState<ConsoleStatus | null>(null)
  useEffect(() => {
    const load = (): void => void window.steamtv.consoles.status().then(setStatus, () => undefined)
    load()
    window.addEventListener(CONSOLES_CHANGED_EVENT, load)
    return () => window.removeEventListener(CONSOLES_CHANGED_EVENT, load)
  }, [])
  return status
}

async function setRoot(dir: string | null): Promise<void> {
  await window.steamtv.consoles.setRoot(dir)
  refreshTabs()
  window.dispatchEvent(new Event(CONSOLES_CHANGED_EVENT))
}

const SOURCE_NOTE: Record<ConsoleStatus['source'], string> = {
  chosen: 'Chosen by you',
  emudeck: 'EmuDeck’s',
  found: 'Found on this TV',
  none: 'Not found yet'
}

/** The folder, what's in it, and (without EmuDeck) where to get it. `onChoose` opens the folder picker (FolderPicker). */
export function ConsoleSetup({ onChoose, list = true }: { onChoose: () => void; list?: boolean }) {
  const status = useConsoleStatus()
  if (!status) return <p className="settings-help">Looking for your games…</p>
  const ready = status.systems.filter((s) => s.ready)
  const missing = status.systems.filter((s) => !s.ready)
  const summary = !status.exists
    ? 'There’s no games folder yet. Choose one, or install EmuDeck and pistonTV finds its folder.'
    : !status.systems.length
      ? 'No games in this folder yet. pistonTV looks inside it for a folder per console (psx, snes, gc…), as EmuDeck makes them.'
      : `${plural(status.systems.length, 'console')} with games: ${ready.length} ready${missing.length ? `, ${missing.length} need${missing.length === 1 ? 's' : ''} an emulator` : ''}. Each ready console has its own tab.`
  return (
    <>
      <div className="setting-list">
        <Row id="consoles-folder" label="Games folder" detail={`${status.root} · ${SOURCE_NOTE[status.source]}`} onSelect={onChoose} />
        {status.source === 'chosen' && (
          <Row
            label="Find it automatically"
            detail={status.emudeckRoot ? `Use EmuDeck’s: ${status.emudeckRoot}` : 'Look for an Emulation/roms folder'}
            onSelect={() => void setRoot(null).then(() => toast('pistonTV finds your games folder itself again'))}
          />
        )}
      </div>
      <p className="settings-help">{summary}</p>
      {!status.emudeckRoot && (
        <>
          <h3 className="settings-heading display">Get EmuDeck</h3>
          {list && <p className="settings-help">EmuDeck sets up the emulators and the folders for your games in one go. pistonTV finds them once it’s done.</p>}
          <KeyHelp url={EMUDECK_URL} steps={EMUDECK_STEPS} />
        </>
      )}
      {list && status.systems.length > 0 && (
        <div className="setting-list console-list" data-focus-memory="consoles-found">
          {[...missing, ...ready].map((s) => (
            <Row key={s.tab} label={s.label} detail={`${plural(s.games, 'game')} · ${s.ready ? 'Ready' : `Needs ${s.emulator}`}`} />
          ))}
        </div>
      )}
    </>
  )
}

/** Choosing the games folder: one with a folder per console inside it. */
export function FolderPicker({ onClose }: { onClose: () => void }) {
  return (
    <FilePicker
      title="Choose your games folder"
      kind="all"
      folders
      folderRow={{ label: (name) => `Use “${name}”`, detail: 'The folder with a folder per console inside it (psx, snes, gc…)' }}
      add={async (entry) => {
        if (entry.kind === 'file') throw new Error('Pick a folder: open it, then choose Use at the top')
        await setRoot(entry.path)
        toast(`pistonTV reads your games from ${entry.name}`)
        onClose()
      }}
      onClose={onClose}
    />
  )
}

function Row({ id, label, detail, onSelect }: { id?: string; label: string; detail?: string; onSelect?: () => void }) {
  return (
    <button id={id} className="setting-row" tabIndex={-1} data-focusable="" data-select-sound="move" onClick={onSelect}>
      <span className="setting-name display">{label}</span>
      {detail && <span className="setting-detail">{detail}</span>}
    </button>
  )
}

/** Settings → Consoles. */
export function ConsolesSettings() {
  const [picking, setPicking] = useState(false)
  const close = useCallback(() => {
    setPicking(false)
    document.querySelector<HTMLElement>('#consoles-folder')?.focus()
  }, [])
  return (
    <>
      <ConsoleSetup onChoose={() => setPicking(true)} />
      {picking && (
        <OverStage>
          <FolderPicker onClose={close} />
        </OverStage>
      )}
    </>
  )
}
