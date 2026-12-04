// Moving between a web page's links with a D-pad: from one box, the best next box one way.
// Shared so it can be tested; the browser's page script (preload/browserGuest.ts) uses it.

export type NavDirection = 'up' | 'down' | 'left' | 'right'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** How far apart two ranges are along one axis (0 when they overlap). */
function gap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.max(a0, b0) - Math.min(a1, b1))
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * The index in `boxes` of where the D-pad goes from `from` (null: nothing chosen yet, so the
 * first thing on screen, reading top-left to bottom-right), or null when nothing lies that way.
 * Things the same way and in line come first; then nearer ones; things off the screen (`view`)
 * count as further away.
 */
export function nextTarget(boxes: Box[], from: Box | null, direction: NavDirection, view: Box): number | null {
  if (!from) {
    let best: number | null = null
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]
      if (!intersects(b, view)) continue
      // Rows within 24px of each other count as one line.
      if (best === null || b.y < boxes[best].y - 24 || (Math.abs(b.y - boxes[best].y) <= 24 && b.x < boxes[best].x)) best = i
    }
    return best
  }

  const fcx = from.x + from.w / 2
  const fcy = from.y + from.h / 2
  let best: number | null = null
  let bestScore = Infinity
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (b.x === from.x && b.y === from.y && b.w === from.w && b.h === from.h) continue
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    let along: number
    let across: number
    switch (direction) {
      case 'down':
        if (!(cy > fcy + 1 && b.y > from.y + 1)) continue
        along = Math.max(0, b.y - (from.y + from.h))
        across = gap(from.x, from.x + from.w, b.x, b.x + b.w)
        break
      case 'up':
        if (!(cy < fcy - 1 && b.y + b.h < from.y + from.h - 1)) continue
        along = Math.max(0, from.y - (b.y + b.h))
        across = gap(from.x, from.x + from.w, b.x, b.x + b.w)
        break
      case 'right':
        if (!(cx > fcx + 1 && b.x > from.x + 1)) continue
        along = Math.max(0, b.x - (from.x + from.w))
        across = gap(from.y, from.y + from.h, b.y, b.y + b.h)
        break
      case 'left':
        if (!(cx < fcx - 1 && b.x + b.w < from.x + from.w - 1)) continue
        along = Math.max(0, from.x - (b.x + b.w))
        across = gap(from.y, from.y + from.h, b.y, b.y + b.h)
        break
    }
    // In line matters most (going down a column of links shouldn't wander sideways); among those
    // in line, the nearest; a little for centres lining up, to break ties between neighbours.
    const centre = direction === 'up' || direction === 'down' ? Math.abs(cx - fcx) : Math.abs(cy - fcy)
    // Off the screen counts as further: half a screen more, so a link in line just past the edge
    // still beats one on screen far to the side.
    const offScreen = intersects(b, view) ? 0 : direction === 'up' || direction === 'down' ? view.h / 2 : view.w / 2
    const score = offScreen + along + across * 3 + centre * 0.05
    if (score < bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}
