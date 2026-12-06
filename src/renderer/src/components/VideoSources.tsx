import { useCallback, useEffect, useState } from 'react'
import type { LocalVideoFolder } from '../../../shared/types'
import { refreshTabs } from '../availableTabs'
import { HOME_CHANGED_EVENT } from '../screens/Settings'
import { FilePicker } from './FilePicker'
import { ActionRow, OverStage } from './GooglePhotos'
import { MediaServerSettings } from './MediaServerSettings'
import { toast } from './Toast'

// Video sources: where the Video tab's films and shows come from, and how to add more. One screen
// with two doors (the Video tab's Customize → Sources, and Settings → General), as Music's is.
// Folders of your own (~/Videos, always, and any added: on this TV, a drive or a share) beside the
// Emby and Jellyfin servers signed in to, each said plainly: what it is, and why you'd want one.

const plural = (n: number, one: string): string => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

/** A home folder's path from ~. */
const short = (path: string): string => path.replace(/^\/home\/[^/]+(?=\/|$)/, '~')

function counts(folder: LocalVideoFolder): string {
  if (!folder.present) return folder.builtIn ? 'Empty' : 'Can’t find it now: is its drive plugged in?'
  const parts = [folder.movies && plural(folder.movies, 'film'), folder.shows && `${plural(folder.shows, 'show')} (${plural(folder.episodes, 'episode')})`].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'No videos in it yet'
}

/** The tab, Home and the bar follow a folder added or removed. */
function changed(): void {
  window.dispatchEvent(new Event(HOME_CHANGED_EVENT))
  refreshTabs()
}

/** `inSettings`: Settings → General, where the headings say they're the Video tab's. */
export function VideoSources({ inSettings = false }: { inSettings?: boolean }) {
  const [folders, setFolders] = useState<LocalVideoFolder[] | null>(null)
  const [picking, setPicking] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)
  const reload = useCallback(() => {
    window.steamtv.media
      .localFolders()
      .then(setFolders)
      .catch(() => setFolders([]))
  }, [])
  useEffect(() => reload(), [reload])

  const builtIn = folders?.find((f) => f.builtIn)
  const added = folders?.filter((f) => !f.builtIn) ?? []

  return (
    <div className="video-sources">
      <div className="settings-group">
        <h3 className="settings-heading display">{inSettings ? 'Video: your folders' : 'Your folders'}</h3>
        <p className="settings-help">
          Videos in these folders show up in the Video tab, named from their files. Episodes are put together into shows when they’re named like “Show S01E02”,
          or sit in a “Season 1” folder. A poster.jpg beside a video becomes its cover; otherwise pistonTV takes a still from it.
        </p>
        <div className="setting-list" data-focus-memory="video-sources-folders">
          {builtIn && <ActionRow label="Videos on this TV" detail={`~/Videos · ${counts(builtIn)}`} onSelect={() => toast('Copy videos into ~/Videos (in Desktop Mode, or over the network) and they’ll show up here')} />}
          {added.map((folder) => (
            <ActionRow
              key={folder.path}
              label={folder.name}
              detail={removing === folder.path ? 'Press again to stop showing this folder (the videos stay where they are)' : `${short(folder.path)} · ${counts(folder)}`}
              onSelect={() => {
                if (removing !== folder.path) return setRemoving(folder.path)
                setRemoving(null)
                void window.steamtv.media.removeLocalFolder(folder.path).then((next) => {
                  setFolders(next)
                  changed()
                  toast(`${folder.name} is no longer in the Video tab`)
                })
              }}
            />
          ))}
          <ActionRow label="Add a folder" detail="On this TV, a USB drive or SD card, or a network share" onSelect={() => setPicking(true)} />
          <ActionRow
            label="Look for new videos now"
            detail={looking ? 'Looking…' : 'pistonTV looks every minute or so anyway'}
            onSelect={() => {
              setLooking(true)
              void window.steamtv.media
                .rescanLocal()
                .then((next) => {
                  setFolders(next)
                  changed()
                })
                .finally(() => setLooking(false))
            }}
          />
        </div>
      </div>
      <MediaServerSettings
        heading={inSettings ? 'Video: Emby & Jellyfin' : 'Emby & Jellyfin'}
        help={
          <p className="settings-help">
            Emby and Jellyfin are free apps you run on a computer or NAS that keep your films and shows organised: posters, descriptions and episode guides
            found for you, and what you’ve watched remembered on every screen, phones too. Have one already? Sign in and everything on it shows up in this tab,
            beside your folders. You don’t need one: folders work on their own.
          </p>
        }
      />
      {picking && (
        <OverStage>
          <FilePicker
            title="Add a folder of videos"
            kind="video"
            folders
            folderRow={{ label: (name) => `Add “${name}”`, detail: 'Its videos, and those in the folders inside it' }}
            add={async (entry) => {
              if (entry.kind === 'file') throw new Error('Pick a folder: open it, then choose Add at the top')
              const next = await window.steamtv.media.addLocalFolder(entry.path)
              setFolders(next)
              setPicking(false)
              changed()
              toast(`Added ${entry.name}: its videos are in the Video tab`)
            }}
            onClose={() => setPicking(false)}
          />
        </OverStage>
      )}
    </div>
  )
}
