// Henry's nav icons (24-gear.svg, 24-power-off.svg), inline so they take the
// tab's colour: white, gold when focused or current.

export function GearIcon() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M10.5 2H13.5L14.1693 3.3386C14.6144 4.22882 15.6464 4.65628 16.5906 4.34154L18.0104 3.86827L20.1317 5.98959L19.6585 7.40939C19.3437 8.35362 19.7712 9.38559 20.6614 9.8307L22 10.5V13.5L20.6614 14.1693C19.7712 14.6144 19.3437 15.6464 19.6585 16.5906L20.1317 18.0104L18.0104 20.1317L16.5906 19.6585C15.6464 19.3437 14.6144 19.7712 14.1693 20.6614L13.5 22H10.5L9.8307 20.6614C9.38559 19.7712 8.35362 19.3437 7.40939 19.6585L5.98959 20.1317L3.86827 18.0104L4.34154 16.5906C4.65628 15.6464 4.22882 14.6144 3.3386 14.1693L2 13.5V10.5L3.3386 9.8307C4.22882 9.38559 4.65628 8.35362 4.34154 7.40939L3.86827 5.98959L5.98959 3.86827L7.40939 4.34154C8.35361 4.65628 9.38559 4.22882 9.8307 3.3386L10.5 2Z" />
      <path d="M15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z" />
    </svg>
  )
}

export function PowerIcon() {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path
        d="M8 3.88068C4.75197 5.39055 2.5 8.6823 2.5 12.5C2.5 17.7467 6.75329 22 12 22C17.2467 22 21.5 17.7467 21.5 12.5C21.5 8.6823 19.248 5.39055 16 3.88068"
        strokeMiterlimit="10"
      />
      <path d="M12 2L12 11" strokeLinecap="square" />
    </svg>
  )
}

/**
 * Henry's 24-grip-dots-vertical.svg: the grip on anything you can pick up and move up and
 * down (Settings → Tabs, a tab's Customize, a game's Playlists). Drawn white wherever it is;
 * the dots are thicker than the file's 1-unit stroke, which is a speck at TV size.
 */
export function MoveIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="square" aria-hidden="true">
      <path d="M8 5H8.01M16 5H16.01M8 12H8.01M16 12H16.01M8 19H8.01M16 19H16.01" />
    </svg>
  )
}

/** A chevron for a row that opens and closes (it turns when open). */
export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="4.5 6.75 9 11.25 13.5 6.75" />
    </svg>
  )
}

/** Play a preview (Settings → Music → Songs). */
export function PlayIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <path d="M5.5 3.6v10.8a.6.6 0 0 0 .9.5l8.4-5.4a.6.6 0 0 0 0-1L6.4 3.1a.6.6 0 0 0-.9.5Z" />
    </svg>
  )
}

/** Stop the preview playing. */
export function StopIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <rect x="4.5" y="4.5" width="9" height="9" rx="1.5" />
    </svg>
  )
}

/** Skip to the next song (Settings → Music → Now playing). */
export function NextIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <path d="M3 3.9v10.2a.6.6 0 0 0 .92.5l7.6-5.1a.6.6 0 0 0 0-1l-7.6-5.1a.6.6 0 0 0-.92.5Z" />
      <rect x="13" y="3.3" width="2.2" height="11.4" rx="0.8" />
    </svg>
  )
}

/** Back to the song before. */
export function PreviousIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <path d="M15 3.9v10.2a.6.6 0 0 1-.92.5l-7.6-5.1a.6.6 0 0 1 0-1l7.6-5.1a.6.6 0 0 1 .92.5Z" />
      <rect x="2.8" y="3.3" width="2.2" height="11.4" rx="0.8" />
    </svg>
  )
}
