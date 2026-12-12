import { describe, expect, it } from 'vitest'
import { drugs } from './drugs'
import { spokenName } from './pronounce'

describe('spokenName', () => {
  it('uses a non-empty custom pronunciation before the dictionary', () => {
    expect(spokenName('Cetirizine 500mg', 'my own spelling')).toBe(
      'my own spelling five hundred milligrams',
    )
  })

  it('looks up dictionary entries without case sensitivity', () => {
    expect(spokenName('CETIRIZINE')).toBe('setirizeen')
  })

  it('speaks strengths and units as words', () => {
    expect(spokenName('Dolo 650')).toBe('dolo six hundred fifty')
    expect(spokenName('Paracetamol 500mg')).toBe(
      'paraseetamol five hundred milligrams',
    )
    expect(spokenName('Vitamin 12mcg')).toBe('Vitamin twelve micrograms')
    expect(spokenName('Medicine 5ml')).toBe('Medicine five millilitres')
    expect(spokenName('Medicine 2 IU')).toBe(
      'Medicine two international units',
    )
  })

  it('leaves unknown names unchanged when they have no strength', () => {
    expect(spokenName('My Unlisted Medicine')).toBe('My Unlisted Medicine')
  })

  it('handles an empty name', () => {
    expect(spokenName('')).toBe('')
  })

  it('contains at least 150 plain-letter dictionary respellings', () => {
    expect(drugs.length).toBeGreaterThanOrEqual(150)
    expect(drugs.every(({ say }) => /^[a-z]+$/.test(say))).toBe(true)
  })
})
