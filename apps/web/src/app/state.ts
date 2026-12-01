import {
  clampCrop,
  clampWindow,
  DEFAULT_CROP,
  DEFAULT_WINDOW_LENGTH,
  defaultWindow,
  exportableFormats,
  resolveTimeline,
  type Crop,
  type ExportFormat,
  type Timeline,
  type TimeWindow,
  type WindowLength,
} from '@figseb/core'
import type { PcmAudio, VisualSource } from '@figseb/media'

export type SoundOrigin = 'file' | 'mic' | 'visual'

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
  readonly sound: Sound | null
  readonly crop: Crop
  readonly length: WindowLength
  readonly window: TimeWindow
  readonly format: ExportFormat
  readonly matte: string
}

export type ProjectAction =
  | { type: 'visual'; visual: Visual }
  | { type: 'sound'; sound: Sound | null }
  | { type: 'crop'; crop: Crop }
  | { type: 'length'; length: WindowLength }
  | { type: 'window'; window: TimeWindow }
  | { type: 'format'; format: ExportFormat }
  | { type: 'matte'; matte: string }
  | { type: 'reset' }

export const MATTES = ['#ffffff', '#0a0a0a', '#8a8a8a'] as const

export const initialState: ProjectState = {
  visual: null,
  sound: null,
  crop: DEFAULT_CROP,
  length: DEFAULT_WINDOW_LENGTH,
  window: { startMs: 0, durationMs: 0 },
  format: 'mp4',
  matte: MATTES[0],
}

export function timelineOf(state: Pick<ProjectState, 'visual' | 'sound'>): Timeline {
  const visual = state.visual?.source
  return resolveTimeline({
    visualKind: visual?.kind ?? 'still',
    visualDurationMs: visual?.durationMs ?? null,
    audioDurationMs: state.sound?.audio.durationMs ?? null,
    audioFromVisual: state.sound?.origin === 'visual',
  })
}

export function boundsOf(state: ProjectState): { totalMs: number; maxMs: number; minMs: number } {
  const timeline = timelineOf(state)
  return { totalMs: timeline.totalMs, maxMs: state.length, minMs: timeline.minMs }
}

function preferredFormat(state: ProjectState): ExportFormat {
  return timelineOf(state).source === 'none' ? 'mp4' : state.format
}

function withTimeline(state: ProjectState, keepStart: boolean): ProjectState {
  const bounds = boundsOf(state)
  const window = keepStart
    ? clampWindow({ startMs: state.window.startMs, durationMs: state.length }, bounds)
    : defaultWindow(bounds)
  const formats = exportableFormats(timelineOf(state))
  const format = formats.includes(state.format) ? state.format : (formats[0] ?? 'webp')
  return { ...state, window, format }
}

export function reducer(state: ProjectState, action: ProjectAction): ProjectState {
  switch (action.type) {
    case 'visual': {
      const keepSound = state.sound && state.sound.origin !== 'visual' ? state.sound : null
      const format = preferredFormat(state)
      return withTimeline(
        { ...state, visual: action.visual, sound: keepSound, crop: DEFAULT_CROP, format },
        false,
      )
    }
    case 'sound':
      return withTimeline({ ...state, sound: action.sound, format: preferredFormat(state) }, false)
    case 'crop':
      return state.visual ? { ...state, crop: clampCrop(action.crop, state.visual.source) } : state
    case 'length':
      return withTimeline({ ...state, length: action.length }, true)
    case 'window':
      return { ...state, window: clampWindow(action.window, boundsOf(state)) }
    case 'format':
      return exportableFormats(timelineOf(state)).includes(action.format)
        ? { ...state, format: action.format }
        : state
    case 'matte':
      return { ...state, matte: action.matte }
    case 'reset':
      return initialState
  }
}
