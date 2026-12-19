import type { Tab } from '../types'

export const TAB_ORDER: readonly Tab[] = ['medications', 'history', 'settings']

export const tabIndex = (tab: Tab) => Math.max(0, TAB_ORDER.indexOf(tab))

/** Scroll position as a fractional page index (0 to 2), clamped. */
export function progressFor(scrollLeft: number, width: number, count = TAB_ORDER.length) {
  if (width <= 0) return 0
  return Math.min(count - 1, Math.max(0, scrollLeft / width))
}

/** The page a swipe will settle on. */
export function settledIndex(progress: number, count = TAB_ORDER.length) {
  return Math.min(count - 1, Math.max(0, Math.round(progress)))
}
