import type { ExportFormat, VisualKind } from './types'

export type TimelineSource = 'audio' | 'visual' | 'none'

export interface TimelineInput {
  readonly visualKind: VisualKind
  readonly visualDurationMs: number | null
  readonly audioDurationMs: number | null
  readonly audioFromVisual: boolean
}

export interface Timeline {
  readonly source: TimelineSource
  readonly totalMs: number
  readonly minMs: number
  readonly followsVisual: boolean
}

export function resolveTimeline(input: TimelineInput): Timeline {
  const visualMs = input.visualKind === 'still' ? null : input.visualDurationMs
  if (input.audioDurationMs !== null && input.audioDurationMs > 0) {
    const followsVisual = input.audioFromVisual && input.visualKind === 'video'
    const minMs = input.visualKind === 'animation' && visualMs !== null ? visualMs : 0
    return { source: 'audio', totalMs: input.audioDurationMs, minMs, followsVisual }
  }
  if (visualMs !== null && visualMs > 0) {
    return {
      source: 'visual',
      totalMs: visualMs,
      minMs: 0,
      followsVisual: input.visualKind === 'video',
    }
  }
  return { source: 'none', totalMs: 0, minMs: 0, followsVisual: false }
}

export function visualTimeAt(
  elapsedMs: number,
  windowStartMs: number,
  timeline: Timeline,
  visualDurationMs: number | null,
): number {
  const base = timeline.source === 'visual' || timeline.followsVisual ? windowStartMs : 0
  const at = base + Math.max(0, elapsedMs)
  if (visualDurationMs === null || visualDurationMs <= 0) return 0
  if (timeline.followsVisual) return Math.min(at, visualDurationMs)
  return at % visualDurationMs
}

export function exportableFormats(timeline: Timeline): readonly ExportFormat[] {
  return timeline.source === 'none' ? ['webp'] : ['mp4', 'webm', 'webp']
}
