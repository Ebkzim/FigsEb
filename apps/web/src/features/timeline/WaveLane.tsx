import type { TimeWindow } from '@figseb/core'
import { computePeaks, type PcmAudio } from '@figseb/media'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import type { Span } from './span'
import styles from './Lanes.module.css'

interface WaveLaneProps {
  readonly audio: PcmAudio
  readonly span: Span
  readonly window: TimeWindow
  readonly height: number
  readonly bars?: number
}

export function WaveLane({ audio, span, window, height, bars = 96 }: WaveLaneProps) {
  const peaks = useMemo(() => {
    const rate = audio.sampleRate / 1000
    const from = Math.max(0, Math.floor(span.startMs * rate))
    const to = Math.min(audio.samples.length, Math.ceil(span.endMs * rate))
    return Array.from(computePeaks(audio.samples.subarray(from, to), bars))
  }, [audio, span.startMs, span.endMs, bars])
  const spanMs = Math.max(1, span.endMs - span.startMs)
  const end = window.startMs + window.durationMs

  return (
    <div className={styles.wave} style={{ height }} aria-hidden="true">
      {peaks.map((peak, index) => {
        const at = span.startMs + ((index + 0.5) / peaks.length) * spanMs
        return (
          <motion.span
            key={index}
            className={styles.bar}
            data-inside={(at >= window.startMs && at <= end) || undefined}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: Math.max(0.06, peak) }}
            transition={{ delay: index * 0.003, type: 'spring', stiffness: 320, damping: 28 }}
          />
        )
      })}
    </div>
  )
}
