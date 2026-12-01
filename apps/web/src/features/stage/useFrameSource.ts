import { visualTimeAt, type Composition } from '@figseb/core'
import { useEffect, useMemo, useRef } from 'react'
import type { Visual } from '../../app/state'
import type { ClockMaster, PreviewClock } from '../../lib/clock'
import { useVideoPair, videoFailed, type VideoPair } from './useVideoElement'

const LOOP_GUARD_S = 0.03
const BEHIND_GUARD_S = 0.08
const PARKED_TOLERANCE_S = 0.04
const SYNC_INTERVAL_MS = 750

export interface FrameSource {
  readonly visual: Visual
  at(now: number): CanvasImageSource | null
}

interface PlaybackState {
  since: number
  failed: boolean
  drawn: boolean
  synced: number
  active: 0 | 1
}

function fresh(): PlaybackState {
  return { since: performance.now(), failed: false, drawn: false, synced: 0, active: 0 }
}

function parked(element: HTMLVideoElement, start: number): boolean {
  return (
    !element.seeking &&
    element.readyState >= 2 &&
    Math.abs(element.currentTime - start) < PARKED_TOLERANCE_S
  )
}

export function useFrameSource(
  visual: Visual,
  composition: Composition,
  clock: PreviewClock,
  paused: boolean,
): FrameSource {
  const pair = useVideoPair(visual.source.kind === 'video' ? visual.blob : null)
  const current = useRef(composition)
  const pausedRef = useRef(paused)
  const state = useRef<PlaybackState>(fresh())
  const last = useRef<{ now: number; image: CanvasImageSource | null } | null>(null)

  useEffect(() => {
    current.current = composition
  }, [composition])

  useEffect(() => {
    pausedRef.current = paused
    if (paused) pair?.forEach((element) => element.pause())
  }, [pair, paused])

  useEffect(() => {
    state.current = fresh()
    if (!pair) return
    const master: ClockMaster = {
      elapsedMs: () => {
        const clip = current.current.clip
        return clip ? pair[state.current.active].currentTime * 1000 - clip.startMs : 0
      },
      seek: (ms) => {
        const clip = current.current.clip
        if (clip) pair[state.current.active].currentTime = (clip.startMs + ms) / 1000
      },
    }
    clock.setMaster(master)
    return () => clock.setMaster(null)
  }, [clock, pair])

  return useMemo<FrameSource>(() => {
    const fromSource = (now: number) =>
      visual.source.frameAt(visualTimeAt(current.current, clock.elapsedMs(now)))

    const fromVideo = (videos: VideoPair, now: number): CanvasImageSource | null => {
      const flags = state.current
      if (flags.failed) return fromSource(now)
      const active = videos[flags.active]
      const standby = videos[flags.active === 0 ? 1 : 0]
      if (active.readyState >= 2) flags.drawn = true
      if (videoFailed(active, flags.drawn, flags.since, now)) {
        flags.failed = true
        clock.setMaster(null)
        return fromSource(now)
      }
      const clip = current.current.clip
      if (!clip) return visual.source.poster()
      const start = clip.startMs / 1000
      const end = (clip.startMs + clip.durationMs) / 1000

      if (!standby.seeking && Math.abs(standby.currentTime - start) >= PARKED_TOLERANCE_S) {
        standby.pause()
        standby.currentTime = start
      }

      if (!active.seeking) {
        const at = active.currentTime
        if (at < start - BEHIND_GUARD_S || at > end + BEHIND_GUARD_S) {
          active.currentTime = start
          clock.resync(0)
        } else if (at >= end - LOOP_GUARD_S || active.ended) {
          if (parked(standby, start)) {
            flags.active = flags.active === 0 ? 1 : 0
            active.pause()
            if (!pausedRef.current) void standby.play().catch(() => undefined)
            clock.resync(0)
            return standby
          }
          active.currentTime = start
          clock.resync(0)
        } else if (now - flags.synced > SYNC_INTERVAL_MS) {
          flags.synced = now
          clock.keepInSync()
        }
        if (active.paused && !pausedRef.current) void active.play().catch(() => undefined)
      }
      if (active.readyState >= 2 && !active.seeking) return active
      return flags.drawn ? null : visual.source.poster()
    }

    return {
      visual,
      at(now) {
        const cached = last.current
        if (cached && cached.now === now) return cached.image
        const image = pair ? fromVideo(pair, now) : fromSource(now)
        last.current = { now, image }
        return image
      },
    }
  }, [clock, pair, visual])
}
