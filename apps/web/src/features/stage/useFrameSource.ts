import { visualTimeAt, type Composition } from '@figseb/core'
import { useEffect, useMemo, useRef } from 'react'
import type { Visual } from '../../app/state'
import type { ClockMaster, PreviewClock } from '../../lib/clock'
import { useVideoElement, videoFailed } from './useVideoElement'

const LOOP_GUARD_S = 0.02
const BEHIND_GUARD_S = 0.08
const SYNC_INTERVAL_MS = 750

export interface FrameSource {
  readonly visual: Visual
  at(now: number): CanvasImageSource | null
}

export function useFrameSource(
  visual: Visual,
  composition: Composition,
  clock: PreviewClock,
  paused: boolean,
): FrameSource {
  const video = useVideoElement(visual.source.kind === 'video' ? visual.blob : null)
  const current = useRef(composition)
  const pausedRef = useRef(paused)
  const state = useRef({ since: 0, failed: false, drawn: false, synced: 0 })
  const last = useRef<{ now: number; image: CanvasImageSource | null } | null>(null)

  useEffect(() => {
    current.current = composition
  }, [composition])

  useEffect(() => {
    pausedRef.current = paused
    if (paused) video?.pause()
  }, [video, paused])

  useEffect(() => {
    state.current = { since: performance.now(), failed: false, drawn: false, synced: 0 }
    if (!video) return
    const master: ClockMaster = {
      elapsedMs: () => {
        const clip = current.current.clip
        return clip ? video.currentTime * 1000 - clip.startMs : 0
      },
      seek: (ms) => {
        const clip = current.current.clip
        if (clip) video.currentTime = (clip.startMs + ms) / 1000
      },
    }
    clock.setMaster(master)
    return () => clock.setMaster(null)
  }, [clock, video])

  return useMemo<FrameSource>(() => {
    const fromSource = (now: number) =>
      visual.source.frameAt(visualTimeAt(current.current, clock.elapsedMs(now)))

    const fromVideo = (element: HTMLVideoElement, now: number): CanvasImageSource | null => {
      const flags = state.current
      if (flags.failed) return fromSource(now)
      if (videoFailed(element, flags.since, now)) {
        flags.failed = true
        clock.setMaster(null)
        return fromSource(now)
      }
      const clip = current.current.clip
      if (!clip) return visual.source.poster()
      const start = clip.startMs / 1000
      const end = (clip.startMs + clip.durationMs) / 1000
      if (!element.seeking) {
        const at = element.currentTime
        if (at < start - BEHIND_GUARD_S || at >= end - LOOP_GUARD_S || element.ended) {
          element.currentTime = start
          clock.resync(0)
        } else if (now - flags.synced > SYNC_INTERVAL_MS) {
          flags.synced = now
          clock.keepInSync()
        }
        if (element.paused && !pausedRef.current) void element.play().catch(() => undefined)
      }
      if (element.readyState >= 2) {
        flags.drawn = true
        return element
      }
      return flags.drawn ? null : visual.source.poster()
    }

    return {
      visual,
      at(now) {
        const cached = last.current
        if (cached && cached.now === now) return cached.image
        const image = video ? fromVideo(video, now) : fromSource(now)
        last.current = { now, image }
        return image
      },
    }
  }, [clock, video, visual])
}
