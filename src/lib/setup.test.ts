import { describe, expect, it } from 'vitest'
import { shouldShowSetup } from './setup'

describe('shouldShowSetup', () => {
  it('does not show after setup is complete', () => {
    expect(shouldShowSetup({ setupDone: true, notif: 'denied', soundTested: false })).toBe(false)
  })

  it('requires both granted notifications and a sound test', () => {
    expect(shouldShowSetup({ setupDone: false, notif: 'granted', soundTested: false })).toBe(true)
    expect(shouldShowSetup({ setupDone: false, notif: 'granted', soundTested: true })).toBe(false)
  })

  it('allows unsupported notifications or a deliberate opt-out after the sound test', () => {
    expect(shouldShowSetup({ setupDone: false, notif: 'unsupported', soundTested: true })).toBe(false)
    expect(shouldShowSetup({ setupDone: false, notif: 'continued', soundTested: true })).toBe(false)
  })

  it('continues to show for denied or undecided notifications until setup is done', () => {
    expect(shouldShowSetup({ setupDone: false, notif: 'denied', soundTested: true })).toBe(true)
    expect(shouldShowSetup({ setupDone: false, notif: 'default', soundTested: true })).toBe(true)
    expect(shouldShowSetup({ setupDone: false, notif: 'denied', soundTested: false })).toBe(true)
  })
})
