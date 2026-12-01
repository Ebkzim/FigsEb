import type { TimeWindow } from '@figseb/core'

export interface Span {
  readonly startMs: number
  readonly endMs: number
}

const FULL_VIEW_MS = 30_000

export function spanLength(totalMs: number, maxMs: number): number {
  if (totalMs <= FULL_VIEW_MS) return totalMs
  return Math.min(totalMs, Math.max(FULL_VIEW_MS, maxMs * 5))
}

export function resolveSpan(
  totalMs: number,
  length: number,
  anchor: number,
  window: TimeWindow,
): Span {
  const maxStart = Math.max(0, totalMs - length)
  const anchored = Math.min(Math.max(0, anchor), maxStart)
  const end = window.startMs + window.durationMs
  const visible = window.startMs >= anchored && end <= anchored + length
  const start = visible
    ? anchored
    : Math.min(Math.max(0, window.startMs + window.durationMs / 2 - length / 2), maxStart)
  return { startMs: start, endMs: start + length }
}
