import { visualTimeAt, type Composition } from '@figseb/core'
import { useEffect, useMemo, useRef } from 'react'
import type { Visual } from '../../app/state'
import type { PreviewClock } from '../../lib/clock'
import { syncVideo, useVideoElement, videoFailed } from './useVideoElement'

const DRIFT_MS = 180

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
  const since = useRef(0)
  const current = useRef(composition)
  const last = useRef<{ now: number; image: CanvasImageSource | null } | null>(null)

  useEffect(() => {
    current.current = composition
  }, [composition])

  useEffect(() => {
    since.current = performance.now()
    if (paused) video?.pause()
  }, [video, paused])

  return useMemo<FrameSource>(
    () => ({
      visual,
      at(now) {
        const cached = last.current
        if (cached && cached.now === now) return cached.image
        const { source } = visual
        const time = visualTimeAt(current.current, clock.elapsedMs(now))
        const image =
          !video || videoFailed(video, since.current, now)
            ? source.frameAt(time)
            : syncVideo(video, time, DRIFT_MS)
              ? video
              : source.poster()
        last.current = { now, image }
        return image
      },
    }),
    [clock, video, visual],
  )
}
