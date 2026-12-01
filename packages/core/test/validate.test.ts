import { describe, expect, it } from 'vitest'
import {
  assertDimensions,
  assertDuration,
  assertFileSize,
  FigsError,
  isHexColor,
  LIMITS,
  toFigsError,
} from '../src'

function codeOf(fn: () => void): string | null {
  try {
    fn()
    return null
  } catch (error) {
    return error instanceof FigsError ? error.code : 'unknown'
  }
}

describe('validate', () => {
  it('checks file sizes per category', () => {
    expect(codeOf(() => assertFileSize('image', 0))).toBe('empty-file')
    expect(codeOf(() => assertFileSize('image', LIMITS.imageBytes + 1))).toBe('file-too-large')
    expect(codeOf(() => assertFileSize('video', LIMITS.imageBytes + 1))).toBeNull()
    expect(codeOf(() => assertFileSize('video', LIMITS.videoBytes + 1))).toBe('file-too-large')
  })

  it('checks dimensions', () => {
    expect(codeOf(() => assertDimensions({ width: 512, height: 512 }))).toBeNull()
    expect(codeOf(() => assertDimensions({ width: 8, height: 512 }))).toBe('invalid-dimensions')
    expect(codeOf(() => assertDimensions({ width: 1.5, height: 512 }))).toBe('invalid-dimensions')
    expect(codeOf(() => assertDimensions({ width: 9000, height: 100 }))).toBe('dimensions-exceeded')
    expect(codeOf(() => assertDimensions({ width: 7000, height: 7000 }))).toBe(
      'dimensions-exceeded',
    )
  })

  it('checks durations', () => {
    expect(codeOf(() => assertDuration(Number.NaN))).toBe('decode-failed')
    expect(codeOf(() => assertDuration(LIMITS.mediaMaxMs + 1))).toBe('duration-exceeded')
    expect(codeOf(() => assertDuration(1_000))).toBeNull()
    expect(codeOf(() => assertDuration(LIMITS.mediaMaxMs + 1, LIMITS.videoMaxMs))).toBeNull()
    expect(codeOf(() => assertDuration(LIMITS.videoMaxMs + 1, LIMITS.videoMaxMs))).toBe(
      'duration-exceeded',
    )
  })

  it('validates hex colors', () => {
    expect(isHexColor('#ffffff')).toBe(true)
    expect(isHexColor('#fff')).toBe(false)
    expect(isHexColor('red')).toBe(false)
  })

  it('normalizes unknown errors', () => {
    expect(toFigsError(new Error('x'), 'decode-failed').code).toBe('decode-failed')
    expect(toFigsError(new DOMException('stop', 'AbortError'), 'encode-failed').code).toBe(
      'aborted',
    )
    const original = new FigsError('file-too-large')
    expect(toFigsError(original, 'decode-failed')).toBe(original)
  })
})
