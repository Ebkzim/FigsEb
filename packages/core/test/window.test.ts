import { describe, expect, it } from 'vitest'
import {
  clampWindow,
  defaultWindow,
  moveWindow,
  resizeWindowEnd,
  resizeWindowStart,
  windowEnd,
} from '../src'

const bounds = { totalMs: 30_000, maxMs: 10_000 }

describe('window', () => {
  it('starts at zero with the max length', () => {
    expect(defaultWindow(bounds)).toEqual({ startMs: 0, durationMs: 10_000 })
    expect(defaultWindow({ totalMs: 3_000, maxMs: 10_000 })).toEqual({
      startMs: 0,
      durationMs: 3_000,
    })
  })

  it('never leaves the timeline', () => {
    expect(moveWindow({ startMs: 25_000, durationMs: 10_000 }, 0, bounds)).toEqual({
      startMs: 20_000,
      durationMs: 10_000,
    })
    expect(moveWindow({ startMs: 1_000, durationMs: 10_000 }, -5_000, bounds).startMs).toBe(0)
  })

  it('enforces min and max duration', () => {
    expect(clampWindow({ startMs: 0, durationMs: 20 }, bounds).durationMs).toBe(100)
    expect(clampWindow({ startMs: 0, durationMs: 50_000 }, bounds).durationMs).toBe(10_000)
    expect(
      clampWindow({ startMs: 0, durationMs: 50 }, { ...bounds, minMs: 2_000 }).durationMs,
    ).toBe(2_000)
  })

  it('caps the minimum at the maximum', () => {
    expect(
      clampWindow({ startMs: 0, durationMs: 0 }, { ...bounds, minMs: 40_000 }).durationMs,
    ).toBe(10_000)
  })

  it('resizes from both edges', () => {
    const win = { startMs: 5_000, durationMs: 5_000 }
    expect(resizeWindowStart(win, 2_000, bounds)).toEqual({ startMs: 2_000, durationMs: 8_000 })
    expect(resizeWindowStart(win, -10_000, bounds)).toEqual({ startMs: 0, durationMs: 10_000 })
    expect(resizeWindowEnd(win, 30_000, bounds)).toEqual({ startMs: 5_000, durationMs: 10_000 })
    expect(windowEnd(resizeWindowEnd(win, 5_010, bounds))).toBe(5_100)
  })
})
