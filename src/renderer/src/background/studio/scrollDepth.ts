// How far down the page on screen you've scrolled, 0 (the top) … 1 (the end): the Studio
// backdrop's camera follows it (studio/scene.ts). Pages scroll by a transform, not natively
// (screens/usePageScroll.ts), so they report it here as they move.

let depth = 0

export const scrollDepth = (): number => depth

export function setScrollDepth(scrollY: number, range: number): void {
  depth = range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0
}
