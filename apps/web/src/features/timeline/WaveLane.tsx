import type { TimeWindow } from '@figseb/core'
import { computePeaks, type PcmAudio } from '@figseb/media'
import { memo, useEffect, useMemo, useRef } from 'react'
import { cssVar } from '../stage/draw'
import type { Span } from './span'
import styles from './Lanes.module.css'

interface WaveLaneProps {
  readonly audio: PcmAudio
  readonly span: Span
  readonly window: TimeWindow
  readonly height: number
  readonly bars?: number
}

const GAP = 2

export const WaveLane = memo(function WaveLane({
  audio,
  span,
  window,
  height,
  bars = 96,
}: WaveLaneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const peaks = useMemo(() => {
    const rate = audio.sampleRate / 1000
    const from = Math.max(0, Math.floor(span.startMs * rate))
    const to = Math.min(audio.samples.length, Math.ceil(span.endMs * rate))
    return computePeaks(audio.samples.subarray(from, to), bars)
  }, [audio, span.startMs, span.endMs, bars])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, devicePixelRatio || 1)
    const width = Math.round(canvas.clientWidth * ratio)
    const tall = Math.round(height * ratio)
    if (canvas.width !== width || canvas.height !== tall) {
      canvas.width = width
      canvas.height = tall
    }
    ctx.clearRect(0, 0, width, tall)
    const spanMs = Math.max(1, span.endMs - span.startMs)
    const slot = width / peaks.length
    const bar = Math.max(1, slot - GAP * ratio)
    const inside = cssVar('--text')
    const outside = cssVar('--faint')
    const pad = 4 * ratio
    for (let i = 0; i < peaks.length; i++) {
      const at = span.startMs + ((i + 0.5) / peaks.length) * spanMs
      const on = at >= window.startMs && at <= window.startMs + window.durationMs
      const value = Math.max(0.06, peaks[i] ?? 0)
      const h = Math.max(1, value * (tall - pad * 2))
      ctx.fillStyle = on ? inside : outside
      ctx.fillRect(i * slot, (tall - h) / 2, bar, h)
    }
  }, [peaks, span.startMs, span.endMs, window.startMs, window.durationMs, height])

  return <canvas ref={canvasRef} className={styles.wave} style={{ height }} aria-hidden="true" />
})
