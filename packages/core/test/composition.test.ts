import { describe, expect, it } from 'vitest'
import {
  availableModes,
  compose,
  exportableFormats,
  visualTimeAt,
  type CompositionInput,
} from '../src'

const base: CompositionInput = {
  visualKind: 'video',
  visualDurationMs: 60_000,
  visualHasAudio: true,
  soundDurationMs: null,
  audioMode: 'original',
  maxMs: 10_000,
  clip: { startMs: 20_000, durationMs: 6_000 },
  soundWindow: { startMs: 0, durationMs: 10_000 },
}

describe('compose video', () => {
  it('uses the clip as duration and its own audio', () => {
    const c = compose(base)
    expect(c.durationMs).toBe(6_000)
    expect(c.mode).toBe('original')
    expect(c.audio).toEqual({ source: 'visual', window: { startMs: 20_000, durationMs: 6_000 } })
    expect(visualTimeAt(c, 1_500)).toBe(21_500)
    expect(visualTimeAt(c, 6_500)).toBe(20_500)
  })

  it('caps the clip at the max length and inside the video', () => {
    const c = compose({ ...base, clip: { startMs: 55_000, durationMs: 30_000 } })
    expect(c.clip).toEqual({ startMs: 50_000, durationMs: 10_000 })
  })

  it('locks a replacement window to the clip length', () => {
    const c = compose({
      ...base,
      audioMode: 'replaced',
      soundDurationMs: 20_000,
      soundWindow: { startMs: 18_000, durationMs: 1_000 },
    })
    expect(c.mode).toBe('replaced')
    expect(c.sound).toEqual({ startMs: 14_000, durationMs: 6_000 })
    expect(c.audio).toEqual({ source: 'sound', window: { startMs: 14_000, durationMs: 6_000 } })
  })

  it('pads short replacement sounds to the clip', () => {
    const c = compose({ ...base, audioMode: 'replaced', soundDurationMs: 2_000 })
    expect(c.sound).toEqual({ startMs: 0, durationMs: 2_000 })
    expect(c.audio?.window.durationMs).toBe(6_000)
  })

  it('falls back to none when the chosen audio is missing', () => {
    expect(compose({ ...base, audioMode: 'replaced' }).mode).toBe('none')
    expect(compose({ ...base, visualHasAudio: false }).mode).toBe('none')
    expect(compose({ ...base, audioMode: 'none' }).audio).toBeNull()
  })
})

describe('compose stills and animations', () => {
  it('has no duration for an image without sound', () => {
    const c = compose({ ...base, visualKind: 'still', visualDurationMs: null, audioMode: 'none' })
    expect(c.durationMs).toBe(0)
    expect(exportableFormats(c)).toEqual(['webp'])
    expect(visualTimeAt(c, 999)).toBe(0)
  })

  it('takes duration from the sound window for an image', () => {
    const c = compose({
      ...base,
      visualKind: 'still',
      visualDurationMs: null,
      audioMode: 'replaced',
      soundDurationMs: 30_000,
      soundWindow: { startMs: 5_000, durationMs: 4_000 },
    })
    expect(c.durationMs).toBe(4_000)
    expect(c.audio).toEqual({ source: 'sound', window: { startMs: 5_000, durationMs: 4_000 } })
    expect(exportableFormats(c)).toEqual(['mp4', 'webm', 'webp'])
  })

  it('loops a gif and keeps at least one cycle of sound', () => {
    const c = compose({
      ...base,
      visualKind: 'animation',
      visualDurationMs: 1_500,
      audioMode: 'replaced',
      soundDurationMs: 30_000,
      soundWindow: { startMs: 0, durationMs: 200 },
    })
    expect(c.durationMs).toBe(1_500)
    expect(visualTimeAt(c, 2_000)).toBe(500)
  })

  it('plays a silent gif once up to the max length', () => {
    const c = compose({
      ...base,
      visualKind: 'animation',
      visualDurationMs: 25_000,
      audioMode: 'none',
    })
    expect(c.durationMs).toBe(10_000)
  })

  it('lists modes per visual', () => {
    expect(availableModes('video', true)).toEqual(['original', 'replaced', 'none'])
    expect(availableModes('video', false)).toEqual(['replaced', 'none'])
    expect(availableModes('still', false)).toEqual(['replaced', 'none'])
  })
})
