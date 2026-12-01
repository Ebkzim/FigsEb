import {
  clampCrop,
  compose,
  DEFAULT_CROP,
  DEFAULT_WINDOW_LENGTH,
  exportableFormats,
  type AudioMode,
  type Composition,
  type Crop,
  type ExportFormat,
  type TimeWindow,
  type WindowLength,
} from '@figseb/core'
import type { PcmAudio, VisualSource } from '@figseb/media'

export type SoundOrigin = 'file' | 'mic'

export interface Visual {
  readonly source: VisualSource
  readonly blob: Blob
  readonly name: string
}

export interface Sound {
  readonly audio: PcmAudio
  readonly name: string
  readonly origin: SoundOrigin
}

export interface ProjectState {
  readonly visual: Visual | null
  readonly visualAudio: PcmAudio | null
  readonly sound: Sound | null
  readonly mode: AudioMode
  readonly crop: Crop
  readonly length: WindowLength
  readonly clip: TimeWindow
  readonly soundWindow: TimeWindow
  readonly format: ExportFormat
  readonly matte: string
}

export type ProjectAction =
  | { type: 'visual'; visual: Visual }
  | { type: 'visual-audio'; audio: PcmAudio | null }
  | { type: 'sound'; sound: Sound | null }
  | { type: 'mode'; mode: AudioMode }
  | { type: 'crop'; crop: Crop }
  | { type: 'length'; length: WindowLength }
  | { type: 'clip'; clip: TimeWindow }
  | { type: 'sound-window'; window: TimeWindow }
  | { type: 'format'; format: ExportFormat }
  | { type: 'matte'; matte: string }
  | { type: 'reset' }

export const MATTES = ['#ffffff', '#0a0a0a', '#8a8a8a'] as const

const FULL: TimeWindow = { startMs: 0, durationMs: DEFAULT_WINDOW_LENGTH }

export const initialState: ProjectState = {
  visual: null,
  visualAudio: null,
  sound: null,
  mode: 'none',
  crop: DEFAULT_CROP,
  length: DEFAULT_WINDOW_LENGTH,
  clip: FULL,
  soundWindow: FULL,
  format: 'mp4',
  matte: MATTES[0],
}

export function compositionOf(state: ProjectState): Composition {
  const source = state.visual?.source
  return compose({
    visualKind: source?.kind ?? 'still',
    visualDurationMs: source?.durationMs ?? null,
    visualHasAudio: state.visualAudio !== null,
    soundDurationMs: state.sound?.audio.durationMs ?? null,
    audioMode: state.mode,
    maxMs: state.length,
    clip: state.clip,
    soundWindow: state.soundWindow,
  })
}

export function audioFor(state: ProjectState, composition: Composition): PcmAudio | null {
  if (!composition.audio) return null
  return composition.audio.source === 'visual' ? state.visualAudio : (state.sound?.audio ?? null)
}

function settle(previous: ProjectState, next: ProjectState): ProjectState {
  const before = compositionOf(previous)
  const after = compositionOf(next)
  const formats = exportableFormats(after)
  const preferred = before.durationMs === 0 && after.durationMs > 0 ? 'mp4' : next.format
  return {
    ...next,
    clip: after.clip && after.clipBounds ? after.clip : next.clip,
    soundWindow: after.sound ?? next.soundWindow,
    format: formats.includes(preferred) ? preferred : (formats[0] ?? 'webp'),
  }
}

function fit(duration: number, previousMax: number, nextMax: number): number {
  return duration >= previousMax ? nextMax : Math.min(duration, nextMax)
}

function update(state: ProjectState, action: ProjectAction): ProjectState {
  switch (action.type) {
    case 'visual':
      return {
        ...state,
        visual: action.visual,
        visualAudio: null,
        mode: state.sound ? 'replaced' : 'none',
        crop: DEFAULT_CROP,
        clip: { startMs: 0, durationMs: state.length },
      }
    case 'visual-audio':
      return {
        ...state,
        visualAudio: action.audio,
        mode: action.audio && state.mode === 'none' && !state.sound ? 'original' : state.mode,
      }
    case 'sound':
      return {
        ...state,
        sound: action.sound,
        mode: action.sound ? 'replaced' : state.visualAudio ? 'original' : 'none',
        soundWindow: { startMs: 0, durationMs: state.length },
      }
    case 'mode':
      return { ...state, mode: action.mode }
    case 'crop':
      return state.visual ? { ...state, crop: clampCrop(action.crop, state.visual.source) } : state
    case 'length':
      return {
        ...state,
        length: action.length,
        clip: {
          ...state.clip,
          durationMs: fit(state.clip.durationMs, state.length, action.length),
        },
        soundWindow: {
          ...state.soundWindow,
          durationMs: fit(state.soundWindow.durationMs, state.length, action.length),
        },
      }
    case 'clip':
      return { ...state, clip: action.clip }
    case 'sound-window':
      return { ...state, soundWindow: action.window }
    case 'format':
      return exportableFormats(compositionOf(state)).includes(action.format)
        ? { ...state, format: action.format }
        : state
    case 'matte':
      return { ...state, matte: action.matte }
    case 'reset':
      return initialState
  }
}

export function reducer(state: ProjectState, action: ProjectAction): ProjectState {
  if (action.type === 'reset') return initialState
  return settle(state, update(state, action))
}
