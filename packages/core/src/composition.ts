import { LIMITS } from './limits'
import type { ExportFormat, TimeWindow, VisualKind } from './types'
import { clampWindow, type WindowBounds } from './window'

export type AudioMode = 'original' | 'replaced' | 'none'
export type AudioSource = 'visual' | 'sound'

export const CLIP_MIN_MS = 300

export interface CompositionInput {
  readonly visualKind: VisualKind
  readonly visualDurationMs: number | null
  readonly visualHasAudio: boolean
  readonly soundDurationMs: number | null
  readonly audioMode: AudioMode
  readonly maxMs: number
  readonly clip: TimeWindow
  readonly soundWindow: TimeWindow
}

export interface AudioPlacement {
  readonly source: AudioSource
  readonly window: TimeWindow
}

export interface Composition {
  readonly visualKind: VisualKind
  readonly visualDurationMs: number | null
  readonly durationMs: number
  readonly mode: AudioMode
  readonly clip: TimeWindow | null
  readonly clipBounds: WindowBounds | null
  readonly sound: TimeWindow | null
  readonly soundBounds: WindowBounds | null
  readonly audio: AudioPlacement | null
}

export function availableModes(
  visualKind: VisualKind,
  visualHasAudio: boolean,
): readonly AudioMode[] {
  return visualKind === 'video' && visualHasAudio
    ? ['original', 'replaced', 'none']
    : ['replaced', 'none']
}

export function effectiveMode(input: CompositionInput): AudioMode {
  if (input.audioMode === 'original' && input.visualKind === 'video' && input.visualHasAudio)
    return 'original'
  if (input.audioMode === 'replaced' && input.soundDurationMs !== null && input.soundDurationMs > 0)
    return 'replaced'
  return 'none'
}

function positive(value: number | null): number {
  return value !== null && Number.isFinite(value) && value > 0 ? value : 0
}

function composeVideo(input: CompositionInput, mode: AudioMode): Composition {
  const total = positive(input.visualDurationMs)
  const clipBounds: WindowBounds = { totalMs: total, maxMs: input.maxMs, minMs: CLIP_MIN_MS }
  const clip = clampWindow(input.clip, clipBounds)
  const base = {
    visualKind: input.visualKind,
    visualDurationMs: total,
    durationMs: clip.durationMs,
    mode,
    clip,
    clipBounds,
  }
  if (mode === 'original') {
    return { ...base, sound: null, soundBounds: null, audio: { source: 'visual', window: clip } }
  }
  if (mode === 'replaced') {
    const soundTotal = positive(input.soundDurationMs)
    const span = Math.min(clip.durationMs, soundTotal)
    const soundBounds: WindowBounds = { totalMs: soundTotal, maxMs: span, minMs: span }
    const sound = clampWindow({ ...input.soundWindow, durationMs: span }, soundBounds)
    return {
      ...base,
      sound,
      soundBounds,
      audio: { source: 'sound', window: { startMs: sound.startMs, durationMs: clip.durationMs } },
    }
  }
  return { ...base, sound: null, soundBounds: null, audio: null }
}

function composeLoop(input: CompositionInput, mode: AudioMode): Composition {
  const loopMs = input.visualKind === 'animation' ? positive(input.visualDurationMs) : 0
  const clip = loopMs > 0 ? { startMs: 0, durationMs: loopMs } : null
  const base = {
    visualKind: input.visualKind,
    visualDurationMs: loopMs > 0 ? loopMs : null,
    mode,
    clip,
    clipBounds: null,
  }
  if (mode === 'replaced') {
    const soundTotal = positive(input.soundDurationMs)
    const minMs = Math.max(LIMITS.windowMinMs, loopMs)
    const soundBounds: WindowBounds = { totalMs: soundTotal, maxMs: input.maxMs, minMs }
    const sound = clampWindow(input.soundWindow, soundBounds)
    return {
      ...base,
      durationMs: sound.durationMs,
      sound,
      soundBounds,
      audio: { source: 'sound', window: sound },
    }
  }
  return {
    ...base,
    durationMs: Math.min(loopMs, input.maxMs),
    sound: null,
    soundBounds: null,
    audio: null,
  }
}

export function compose(input: CompositionInput): Composition {
  const mode = effectiveMode(input)
  return input.visualKind === 'video' ? composeVideo(input, mode) : composeLoop(input, mode)
}

export function visualTimeAt(composition: Composition, elapsedMs: number): number {
  const elapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0)
  const { clip } = composition
  if (!clip || clip.durationMs <= 0) return 0
  if (composition.visualKind === 'video') return clip.startMs + (elapsed % clip.durationMs)
  return elapsed % clip.durationMs
}

export function exportableFormats(composition: Composition): readonly ExportFormat[] {
  return composition.durationMs > 0 ? ['mp4', 'webm', 'webp'] : ['webp']
}
