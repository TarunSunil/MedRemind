import { describe, expect, it } from 'vitest'
import { todaySchedule } from './todaySchedule'
import type { DoseLog, Medication } from '../types'

const medication: Medication = { id: 'med-1', name: 'Cetirizine', times: ['08:00', '20:00'], startDate: '2026-12-01', durationDays: 30, createdAt: 1 }

describe('todaySchedule', () => {
  it('sorts today doses and marks the next unlogged dose', () => {
    const result = todaySchedule([medication], [], new Date(2026, 11, 16, 12, 0))
    expect(result.map((dose) => dose.status)).toEqual(['LATER', 'NEXT'])
    expect(result[0].scheduledAt).toBe(new Date(2026, 11, 16, 8, 0).getTime())
  })

  it('uses logged statuses and omits courses outside their dates', () => {
    const log: DoseLog = { id: 'log-1', medId: medication.id, medName: medication.name, scheduledAt: new Date(2026, 11, 16, 8, 0).getTime(), loggedAt: 1, status: 'TAKEN' }
    const expired = { ...medication, id: 'expired', startDate: '2026-10-01', durationDays: 2 }
    expect(todaySchedule([medication, expired], [log], new Date(2026, 11, 16, 12, 0)).map((dose) => dose.status)).toEqual(['TAKEN', 'NEXT'])
  })

  it('keeps simultaneous medication outcomes separate by medicine id', () => {
    const second = { ...medication, id: 'med-2', name: 'Metformin' }
    const log: DoseLog = { id: 'log-1', medId: medication.id, medName: medication.name, scheduledAt: new Date(2026, 11, 16, 8, 0).getTime(), loggedAt: 1, status: 'TAKEN' }
    expect(todaySchedule([medication, second], [log], new Date(2026, 11, 16, 12, 0)).map((dose) => dose.status)).toEqual(['TAKEN', 'LATER', 'NEXT', 'LATER'])
  })
})
