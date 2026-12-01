import { describe, expect, it } from 'vitest'
import type { VisualSource } from '@figseb/media'
import {
  initialState,
  reducer,
  timelineOf,
  type ProjectState,
  type Sound,
  type Visual,
} from '../src/app/state'

function visual(
  kind: VisualSource['kind'],
  durationMs: number | null = null,
  hasAudio = false,
): Visual {
  const source: VisualSource = {
    kind,
    width: 800,
    height: 600,
    durationMs,
    hasAlpha: false,
    hasAudio,
    frameAt: () => null,
    poster: () => null,
    frames: async function* () {},
    dispose: () => undefined,
  }
  return { source, blob: new Blob(), name: 'x' }
}

function sound(durationMs: number, origin: Sound['origin'] = 'file'): Sound {
  const sampleRate = 1000
  return {
    audio: { samples: new Float32Array(durationMs), sampleRate, durationMs },
    name: 'a',
    origin,
  }
}

function run(...actions: Parameters<typeof reducer>[1][]): ProjectState {
  return actions.reduce(reducer, initialState)
}

describe('project state', () => {
  it('forces webp for a still without sound', () => {
    const state = run({ type: 'visual', visual: visual('still') })
    expect(state.format).toBe('webp')
    expect(timelineOf(state).source).toBe('none')
  })

  it('switches back to mp4 when sound arrives', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'sound', sound: sound(20_000) },
    )
    expect(state.format).toBe('mp4')
    expect(state.window).toEqual({ startMs: 0, durationMs: 10_000 })
  })

  it('keeps the start when the length changes', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'sound', sound: sound(20_000) },
      { type: 'window', window: { startMs: 8_000, durationMs: 10_000 } },
      { type: 'length', length: 5000 },
    )
    expect(state.window).toEqual({ startMs: 8_000, durationMs: 5_000 })
  })

  it('drops sound taken from a replaced video', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 8_000, true) },
      { type: 'sound', sound: sound(8_000, 'visual') },
      { type: 'visual', visual: visual('still') },
    )
    expect(state.sound).toBeNull()
    expect(state.format).toBe('webp')
  })

  it('keeps an external sound across visual changes', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'sound', sound: sound(4_000) },
      { type: 'format', format: 'webm' },
      { type: 'visual', visual: visual('animation', 1_000) },
    )
    expect(state.sound?.name).toBe('a')
    expect(state.format).toBe('webm')
    expect(state.window.durationMs).toBe(4_000)
  })

  it('rejects formats outside the timeline', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'format', format: 'mp4' },
    )
    expect(state.format).toBe('webp')
  })

  it('clamps crop to the source', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'crop', crop: { x: 0, y: 0, zoom: 10 } },
    )
    expect(state.crop.zoom).toBe(4)
    expect(state.crop.x).toBeCloseTo(75 / 800)
  })

  it('resets everything', () => {
    expect(run({ type: 'visual', visual: visual('still') }, { type: 'reset' })).toBe(initialState)
  })
})
