import { describe, expect, it } from 'vitest'
import type { Medication } from '../types'
import { nextDose } from './schedule'

const med = (overrides: Partial<Medication> = {}): Medication => ({
  id: 'a',
  name: 'Cetirizine',
  times: ['08:00', '13:30', '19:30'],
  startDate: '2026-01-01',
  durationDays: 5,
  createdAt: 0,
  ...overrides,
})

const dateAt = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime()

describe('nextDose', () => {
  it('returns the earliest time strictly after the cursor and skips earlier times today', () => {
    expect(nextDose([med()], dateAt('2026-01-02', '13:30'))?.at).toBe(
      dateAt('2026-01-02', '19:30'),
    )
  })

  it('advances to the next day after the last scheduled time today', () => {
    expect(nextDose([med()], dateAt('2026-01-02', '19:30'))?.at).toBe(
      dateAt('2026-01-03', '08:00'),
    )
  })

  it('merges medicines due at the same minute', () => {
    const other = med({ id: 'b', name: 'Vitamin D', times: ['13:30'] })
    expect(nextDose([med(), other], dateAt('2026-01-02', '09:00'))).toEqual({
      at: dateAt('2026-01-02', '13:30'),
      meds: [med(), other],
    })
  })

  it('starts a future course on its start date', () => {
    const future = med({ startDate: '2026-01-04' })
    expect(nextDose([future], dateAt('2026-01-01', '00:00'))?.at).toBe(
      dateAt('2026-01-04', '08:00'),
    )
  })

  it('returns null after the final dose of a one-day course', () => {
    expect(nextDose([med({ durationDays: 1, times: ['08:00'] })], dateAt('2026-01-01', '08:00'))).toBeNull()
  })

  it('stops scheduling after the final day of a multi-day course', () => {
    expect(
      nextDose([med({ durationDays: 2, times: ['19:30'] })], dateAt('2026-01-02', '19:30')),
    ).toBeNull()
  })

  it('returns exactly the scheduled doses across the full course', () => {
    const course = med()
    let cursor = dateAt('2026-01-01', '00:00')
    const doses: number[] = []
    let next = nextDose([course], cursor)
    while (next) {
      doses.push(next.at)
      cursor = next.at
      next = nextDose([course], cursor)
    }
    expect(doses).toHaveLength(15)
  })
})
