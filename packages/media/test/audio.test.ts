import { describe, expect, it } from 'vitest'
import { computePeaks, mixToMono, pcmFromSamples, sliceAudio } from '../src/audio'

describe('audio', () => {
  it('mixes channels to mono', () => {
    const mono = mixToMono([new Float32Array([1, 0, -1]), new Float32Array([0, 1, -1])])
    expect(Array.from(mono)).toEqual([0.5, 0.5, -1])
    expect(mixToMono([])).toHaveLength(0)
  })

  it('computes normalized peaks', () => {
    const peaks = computePeaks(new Float32Array([0.1, -0.5, 0.25, 0.25]), 2)
    expect(Array.from(peaks)).toEqual([1, 0.5])
    expect(Array.from(computePeaks(new Float32Array(), 3))).toEqual([0, 0, 0])
  })

  it('slices a window and pads past the end', () => {
    const audio = pcmFromSamples(new Float32Array([0.1, 0.2, 0.3, 0.4]), 1000)
    const clip = sliceAudio(audio, { startMs: 2, durationMs: 4 })
    expect(clip.samples[0]).toBeCloseTo(0.3)
    expect(clip.samples[1]).toBeCloseTo(0.4)
    expect(Array.from(clip.samples.subarray(2))).toEqual([0, 0])
    expect(clip.durationMs).toBe(4)
  })

  it('applies gain, fades and clipping', () => {
    const audio = pcmFromSamples(new Float32Array(10).fill(0.8), 1000)
    const clip = sliceAudio(audio, { startMs: 0, durationMs: 10 }, { gain: 2, fadeMs: 2 })
    expect(clip.samples[0]).toBe(0)
    expect(clip.samples[5]).toBe(1)
    expect(clip.samples[9]).toBe(0)
  })
})
