import { describe, expect, it } from 'vitest'
import { RelayError } from '../src/errors.ts'
import { normalizePhone } from '../src/phone.ts'

describe('normalizePhone', () => {
  it('adds brazil ddi to local numbers', () => {
    expect(normalizePhone('(31) 99810-0144')).toBe('5531998100144')
    expect(normalizePhone('31 9810 0144')).toBe('553198100144')
  })

  it('keeps international numbers', () => {
    expect(normalizePhone('+55 31 99810-0144')).toBe('5531998100144')
    expect(normalizePhone('0044 7700 900123')).toBe('447700900123')
  })

  it('rejects junk', () => {
    expect(() => normalizePhone('123')).toThrow(RelayError)
    expect(() => normalizePhone('0'.repeat(12))).toThrow(RelayError)
    expect(() => normalizePhone('9'.repeat(16))).toThrow(RelayError)
    expect(() => normalizePhone('031 99810 0144')).toThrow(RelayError)
    expect(() => normalizePhone('5555555555555')).toThrow(RelayError)
  })
})
