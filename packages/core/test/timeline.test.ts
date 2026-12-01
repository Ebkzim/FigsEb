import { describe, expect, it } from 'vitest'
import { exportableFormats, resolveTimeline, visualTimeAt } from '../src'

describe('timeline', () => {
  it('has no timeline for a still without sound', () => {
    const timeline = resolveTimeline({
      visualKind: 'still',
      visualDurationMs: null,
      audioDurationMs: null,
      audioFromVisual: false,
    })
    expect(timeline.source).toBe('none')
    expect(exportableFormats(timeline)).toEqual(['webp'])
  })

  it('uses the sound when present and a gif cycle as minimum', () => {
    const timeline = resolveTimeline({
      visualKind: 'animation',
      visualDurationMs: 1_200,
      audioDurationMs: 8_000,
      audioFromVisual: false,
    })
    expect(timeline).toEqual({
      source: 'audio',
      totalMs: 8_000,
      minMs: 1_200,
      followsVisual: false,
    })
    expect(visualTimeAt(2_500, 3_000, timeline, 1_200)).toBe(100)
  })

  it('follows the video when sound comes from it', () => {
    const timeline = resolveTimeline({
      visualKind: 'video',
      visualDurationMs: 20_000,
      audioDurationMs: 20_000,
      audioFromVisual: true,
    })
    expect(timeline.followsVisual).toBe(true)
    expect(visualTimeAt(1_000, 4_000, timeline, 20_000)).toBe(5_000)
  })

  it('loops a muted visual timeline from the window start', () => {
    const timeline = resolveTimeline({
      visualKind: 'video',
      visualDurationMs: 6_000,
      audioDurationMs: null,
      audioFromVisual: false,
    })
    expect(timeline.source).toBe('visual')
    expect(visualTimeAt(500, 2_000, timeline, 6_000)).toBe(2_500)
  })

  it('loops a video under replaced sound from zero', () => {
    const timeline = resolveTimeline({
      visualKind: 'video',
      visualDurationMs: 2_000,
      audioDurationMs: 9_000,
      audioFromVisual: false,
    })
    expect(visualTimeAt(4_500, 3_000, timeline, 2_000)).toBe(500)
  })
})
