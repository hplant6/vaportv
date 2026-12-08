import type { ScrollWay } from './scene'

// Which way you're scrolling, for the Studio backdrop's camera (studio/scene.ts): rows and pages
// scroll by an offset, not natively, and report each move here (input/drag.ts's useDrag). The camera
// goes the same way while you scroll and comes back once you stop.

/** How long after the last move scrolling counts as stopped: a held button's repeats come quicker. */
const STOPPED_MS = 700

const last = { x: { way: 0, at: -Infinity }, y: { way: 0, at: -Infinity } }

export function reportScroll(axis: 'x' | 'y', way: number): void {
  last[axis] = { way, at: performance.now() }
}

/** -1, 0 or 1 on each axis: the way you're scrolling now (down and right are 1), 0 once you've stopped. */
export function scrollWay(now = performance.now()): ScrollWay {
  return {
    x: now - last.x.at < STOPPED_MS ? last.x.way : 0,
    y: now - last.y.at < STOPPED_MS ? last.y.way : 0
  }
}
