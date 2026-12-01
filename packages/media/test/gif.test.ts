import { describe, expect, it } from 'vitest'
import { frameIndexAt, frameOffsets, normalizeGifDelay } from '../src/gif'

describe('gif timing', () => {
  it('normalizes tiny delays like browsers do', () => {
    expect(normalizeGifDelay(0)).toBe(100)
    expect(normalizeGifDelay(10)).toBe(100)
    expect(normalizeGifDelay(20)).toBe(20)
    expect(normalizeGifDelay(Number.NaN)).toBe(100)
  })

  it('builds offsets and loops lookups', () => {
    const { offsets, durationMs } = frameOffsets([50, 0, 150])
    expect(offsets).toEqual([0, 50, 150])
    expect(durationMs).toBe(300)
    expect(frameIndexAt(offsets, durationMs, 0)).toBe(0)
    expect(frameIndexAt(offsets, durationMs, 149)).toBe(1)
    expect(frameIndexAt(offsets, durationMs, 299)).toBe(2)
    expect(frameIndexAt(offsets, durationMs, 350)).toBe(1)
    expect(frameIndexAt([0], 0, 999)).toBe(0)
  })
})
