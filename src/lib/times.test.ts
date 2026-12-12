import { describe, expect, it } from 'vitest'
import { assignTimes, to12h } from './times'

describe('assignTimes', () => {
  it('uses the established one-, two-, and three-dose schedules', () => {
    expect(assignTimes(1)).toEqual(['09:00'])
    expect(assignTimes(2)).toEqual(['09:00', '21:00'])
    expect(assignTimes(3)).toEqual(['08:00', '13:30', '19:30'])
  })

  it('spreads four doses across the configured waking day', () => {
    expect(assignTimes(4)).toEqual(['08:00', '12:45', '17:15', '22:00'])
  })

  it('uses a safe waking-day range when the configured range is invalid', () => {
    expect(assignTimes(4, '', '')).toEqual(['08:00', '12:45', '17:15', '22:00'])
    expect(assignTimes(Number.NaN)).toEqual(['09:00'])
  })

  it('formats a 24-hour time as a readable 12-hour time', () => {
    expect(to12h('00:05')).toBe('12:05 AM')
    expect(to12h('13:30')).toBe('1:30 PM')
  })
})
