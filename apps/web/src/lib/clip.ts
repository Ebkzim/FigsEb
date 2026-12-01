import type { TimeWindow } from '@figseb/core'
import { sliceAudio, type PcmAudio } from '@figseb/media'

export interface LazyClip {
  get(): PcmAudio
}

const FADE_MS = 12

export function lazyClip(source: PcmAudio, window: TimeWindow): LazyClip {
  let cached: PcmAudio | null = null
  return {
    get() {
      cached ??= sliceAudio(source, window, { fadeMs: FADE_MS })
      return cached
    },
  }
}
