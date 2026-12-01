import { assertDuration, FigsError, LIMITS, type TimeWindow } from '@figseb/core'
import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'

export const SAMPLE_RATE = 48_000
const WEB_AUDIO_MAX_BYTES = 256 * 1024 * 1024

export interface PcmAudio {
  readonly samples: Float32Array
  readonly sampleRate: number
  readonly durationMs: number
}

export function pcmFromSamples(samples: Float32Array, sampleRate: number): PcmAudio {
  return { samples, sampleRate, durationMs: (samples.length / sampleRate) * 1000 }
}

export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0]
  if (!first) return new Float32Array(0)
  if (channels.length === 1) return first
  const length = Math.min(...channels.map((channel) => channel.length))
  const out = new Float32Array(length)
  for (const channel of channels) {
    for (let i = 0; i < length; i++) out[i] = (out[i] ?? 0) + (channel[i] ?? 0)
  }
  const gain = 1 / channels.length
  for (let i = 0; i < length; i++) out[i] = (out[i] ?? 0) * gain
  return out
}

function bufferChannels(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index))
}

async function decodeWithWebAudio(blob: Blob): Promise<PcmAudio> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE)
  const buffer = await context.decodeAudioData(await blob.arrayBuffer())
  return pcmFromSamples(mixToMono(bufferChannels(buffer)), buffer.sampleRate)
}

async function decodeWithDemuxer(blob: Blob, maxMs: number): Promise<PcmAudio> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw new FigsError('no-audio-track')
    if (!(await track.canDecode())) throw new FigsError('unsupported-codec')
    assertDuration((await track.computeDuration()) * 1000, maxMs)
    const parts: Float32Array[] = []
    let sampleRate = 0
    let total = 0
    for await (const { buffer } of new AudioBufferSink(track).buffers()) {
      sampleRate ||= buffer.sampleRate
      const mono = mixToMono(bufferChannels(buffer)).slice()
      parts.push(mono)
      total += mono.length
    }
    if (total === 0 || sampleRate === 0) throw new FigsError('no-audio-track')
    const samples = new Float32Array(total)
    let offset = 0
    for (const part of parts) {
      samples.set(part, offset)
      offset += part.length
    }
    return pcmFromSamples(samples, sampleRate)
  } finally {
    input.dispose()
  }
}

export interface DecodeOptions {
  readonly streaming?: boolean
  readonly maxMs?: number
}

export async function decodeAudio(blob: Blob, options: DecodeOptions = {}): Promise<PcmAudio> {
  const maxMs = options.maxMs ?? LIMITS.mediaMaxMs
  let audio: PcmAudio
  if (options.streaming) {
    try {
      audio = await decodeWithDemuxer(blob, maxMs)
    } catch (error) {
      if (error instanceof FigsError && error.code !== 'decode-failed') throw error
      if (blob.size > WEB_AUDIO_MAX_BYTES) throw error
      audio = await decodeWithWebAudio(blob)
    }
  } else {
    try {
      audio = await decodeWithWebAudio(blob)
    } catch {
      audio = await decodeWithDemuxer(blob, maxMs)
    }
  }
  if (audio.samples.length === 0) throw new FigsError('no-audio-track')
  assertDuration(audio.durationMs, maxMs)
  return audio
}

export function computePeaks(samples: Float32Array, buckets: number): Float32Array {
  const count = Math.max(1, Math.floor(buckets))
  const peaks = new Float32Array(count)
  if (samples.length === 0) return peaks
  const step = samples.length / count
  let max = 0
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step)
    const end = Math.max(start + 1, Math.floor((b + 1) * step))
    let peak = 0
    for (let i = start; i < end && i < samples.length; i++) {
      const value = Math.abs(samples[i] ?? 0)
      if (value > peak) peak = value
    }
    peaks[b] = peak
    if (peak > max) max = peak
  }
  if (max > 0) for (let b = 0; b < count; b++) peaks[b] = (peaks[b] ?? 0) / max
  return peaks
}

export interface SliceOptions {
  readonly gain?: number
  readonly fadeMs?: number
}

export function sliceAudio(
  audio: PcmAudio,
  window: TimeWindow,
  options: SliceOptions = {},
): PcmAudio {
  const { sampleRate } = audio
  const start = Math.max(0, Math.round((window.startMs / 1000) * sampleRate))
  const length = Math.max(0, Math.round((window.durationMs / 1000) * sampleRate))
  const end = Math.min(audio.samples.length, start + length)
  const out = new Float32Array(length)
  out.set(audio.samples.subarray(start, end))
  const gain = options.gain ?? 1
  const fade = Math.min(
    Math.floor(length / 2),
    Math.round(((options.fadeMs ?? 0) / 1000) * sampleRate),
  )
  for (let i = 0; i < length; i++) {
    let factor = gain
    if (fade > 0 && i < fade) factor *= i / fade
    if (fade > 0 && i >= length - fade) factor *= (length - 1 - i) / fade
    out[i] = Math.max(-1, Math.min(1, (out[i] ?? 0) * factor))
  }
  return pcmFromSamples(out, sampleRate)
}

export function toAudioBuffer(audio: PcmAudio): AudioBuffer {
  const buffer = new AudioBuffer({
    length: Math.max(1, audio.samples.length),
    numberOfChannels: 1,
    sampleRate: audio.sampleRate,
  })
  buffer.copyToChannel(audio.samples as Float32Array<ArrayBuffer>, 0)
  return buffer
}
