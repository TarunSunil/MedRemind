import { describe, expect, it } from 'vitest'
import { progressFor, settledIndex, tabIndex, TAB_ORDER } from './pager'

describe('pager helpers', () => {
  it('orders the tabs and finds their index', () => {
    expect(TAB_ORDER).toEqual(['medications', 'history', 'settings'])
    expect(tabIndex('settings')).toBe(2)
  })
  it('turns scroll position into a clamped page progress', () => {
    expect(progressFor(0, 390)).toBe(0)
    expect(progressFor(195, 390)).toBe(0.5)
    expect(progressFor(10_000, 390)).toBe(2)
    expect(progressFor(-30, 390)).toBe(0)
    expect(progressFor(100, 0)).toBe(0)
  })
  it('settles on the nearest page', () => {
    expect(settledIndex(0.49)).toBe(0)
    expect(settledIndex(0.51)).toBe(1)
    expect(settledIndex(1.9)).toBe(2)
    expect(settledIndex(7)).toBe(2)
  })
})
