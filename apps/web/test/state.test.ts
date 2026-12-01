import type { PcmAudio, VisualSource } from '@figseb/media'
import { describe, expect, it } from 'vitest'
import {
  audioFor,
  compositionOf,
  initialState,
  reducer,
  type ProjectAction,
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
    thumbnails: async () => [],
    frames: async function* () {},
    dispose: () => undefined,
  }
  return { source, blob: new Blob(), name: 'x' }
}

function pcm(durationMs: number): PcmAudio {
  return { samples: new Float32Array(durationMs), sampleRate: 1000, durationMs }
}

function sound(durationMs: number): Sound {
  return { audio: pcm(durationMs), name: 'a', origin: 'file' }
}

function run(...actions: ProjectAction[]): ProjectState {
  return actions.reduce(reducer, initialState)
}

describe('project state', () => {
  it('makes a still without sound a static sticker', () => {
    const state = run({ type: 'visual', visual: visual('still') })
    expect(state.mode).toBe('none')
    expect(state.format).toBe('webp')
    expect(compositionOf(state).durationMs).toBe(0)
  })

  it('switches to video formats when a sound is added to an image', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'sound', sound: sound(20_000) },
    )
    expect(state.mode).toBe('replaced')
    expect(state.format).toBe('mp4')
    expect(compositionOf(state).durationMs).toBe(10_000)
  })

  it('uses the video track once it is decoded', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 60_000, true) },
      { type: 'visual-audio', audio: pcm(60_000) },
    )
    expect(state.mode).toBe('original')
    const composition = compositionOf(state)
    expect(composition.audio?.source).toBe('visual')
    expect(audioFor(state, composition)).toBe(state.visualAudio)
  })

  it('trims long videos and keeps the clip inside bounds', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 60_000, true) },
      { type: 'clip', clip: { startMs: 58_000, durationMs: 9_000 } },
    )
    expect(state.clip).toEqual({ startMs: 51_000, durationMs: 9_000 })
  })

  it('locks a replacement sound to the clip on videos', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 60_000, true) },
      { type: 'clip', clip: { startMs: 0, durationMs: 4_000 } },
      { type: 'sound', sound: sound(30_000) },
      { type: 'sound-window', window: { startMs: 12_000, durationMs: 9_000 } },
    )
    expect(compositionOf(state).sound).toEqual({ startMs: 12_000, durationMs: 4_000 })
  })

  it('lets the user mute a video', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 8_000, true) },
      { type: 'visual-audio', audio: pcm(8_000) },
      { type: 'mode', mode: 'none' },
    )
    const composition = compositionOf(state)
    expect(composition.audio).toBeNull()
    expect(composition.durationMs).toBe(8_000)
  })

  it('keeps a trimmed clip when the max length grows', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 60_000) },
      { type: 'clip', clip: { startMs: 10_000, durationMs: 3_000 } },
      { type: 'length', length: 5000 },
      { type: 'length', length: 10000 },
    )
    expect(state.clip).toEqual({ startMs: 10_000, durationMs: 3_000 })
  })

  it('drops the video track when the visual changes', () => {
    const state = run(
      { type: 'visual', visual: visual('video', 8_000, true) },
      { type: 'visual-audio', audio: pcm(8_000) },
      { type: 'visual', visual: visual('still') },
    )
    expect(state.visualAudio).toBeNull()
    expect(state.mode).toBe('none')
    expect(state.format).toBe('webp')
  })

  it('rejects formats that need a duration', () => {
    const state = run(
      { type: 'visual', visual: visual('still') },
      { type: 'format', format: 'mp4' },
    )
    expect(state.format).toBe('webp')
  })

  it('resets everything', () => {
    expect(run({ type: 'visual', visual: visual('still') }, { type: 'reset' })).toBe(initialState)
  })
})
