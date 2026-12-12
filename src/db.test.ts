import { describe, expect, it } from 'vitest'
import { validateBackup } from './db'

describe('validateBackup', () => {
  it('preserves an optional medicine pronunciation through backup data', () => {
    const backup = {
      v: 1,
      meds: [
        {
          id: 'medicine-1',
          name: 'Cetirizine',
          say: 'setirizeen',
          times: ['09:00'],
          startDate: '2026-01-01',
          durationDays: 5,
          createdAt: 0,
        },
      ],
      logs: [],
      theme: 'system',
    }

    const restored = validateBackup(JSON.parse(JSON.stringify(backup)))

    expect(restored.meds[0].say).toBe('setirizeen')
  })

  it('rejects invalid custom pronunciation data', () => {
    const backup = {
      v: 1,
      meds: [
        {
          id: 'medicine-1',
          name: 'Cetirizine',
          say: 42,
          times: ['09:00'],
          startDate: '2026-01-01',
          durationDays: 5,
          createdAt: 0,
        },
      ],
      logs: [],
      theme: 'system',
    }

    expect(() => validateBackup(backup)).toThrow(
      'The backup file is incomplete or has an unsupported format.',
    )
  })
})
