import { LIMITS } from './limits'
import { clamp, finiteOr } from './math'
import type { TimeWindow } from './types'

export interface WindowBounds {
  readonly totalMs: number
  readonly maxMs: number
  readonly minMs?: number
}

function resolveBounds(bounds: WindowBounds): { total: number; max: number; min: number } {
  const total = Math.max(0, finiteOr(bounds.totalMs, 0))
  const max = Math.max(0, Math.min(total, finiteOr(bounds.maxMs, 0)))
  const min = Math.min(max, Math.max(LIMITS.windowMinMs, finiteOr(bounds.minMs ?? 0, 0)))
  return { total, max, min }
}

export function defaultWindow(bounds: WindowBounds): TimeWindow {
  const { max } = resolveBounds(bounds)
  return { startMs: 0, durationMs: Math.round(max) }
}

export function clampWindow(window: TimeWindow, bounds: WindowBounds): TimeWindow {
  const { total, max, min } = resolveBounds(bounds)
  const durationMs = clamp(finiteOr(window.durationMs, max), min, max)
  const startMs = clamp(finiteOr(window.startMs, 0), 0, total - durationMs)
  return { startMs: Math.round(startMs), durationMs: Math.round(durationMs) }
}

export function moveWindow(window: TimeWindow, deltaMs: number, bounds: WindowBounds): TimeWindow {
  return clampWindow({ ...window, startMs: window.startMs + deltaMs }, bounds)
}

export function resizeWindowStart(
  window: TimeWindow,
  startMs: number,
  bounds: WindowBounds,
): TimeWindow {
  const { min, max } = resolveBounds(bounds)
  const end = window.startMs + window.durationMs
  const start = clamp(startMs, Math.max(0, end - max), end - min)
  return clampWindow({ startMs: start, durationMs: end - start }, bounds)
}

export function resizeWindowEnd(
  window: TimeWindow,
  endMs: number,
  bounds: WindowBounds,
): TimeWindow {
  const { total, min, max } = resolveBounds(bounds)
  const end = clamp(endMs, window.startMs + min, Math.min(total, window.startMs + max))
  return clampWindow({ startMs: window.startMs, durationMs: end - window.startMs }, bounds)
}

export function windowEnd(window: TimeWindow): number {
  return window.startMs + window.durationMs
}
