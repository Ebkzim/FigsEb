import {
  formatTime,
  moveWindow,
  resizeWindowEnd,
  resizeWindowStart,
  type TimeWindow,
  type WindowBounds,
} from '@figseb/core'
import { computePeaks, type PcmAudio } from '@figseb/media'
import { motion } from 'motion/react'
import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import type { PreviewClock } from '../../lib/clock'
import styles from './Waveform.module.css'

const BARS = 88

type Grip = 'move' | 'start' | 'end'

interface WaveformProps {
  readonly audio: PcmAudio
  readonly window: TimeWindow
  readonly bounds: WindowBounds
  readonly clock: PreviewClock
  readonly onChange: (window: TimeWindow) => void
}

export function Waveform({ audio, window, bounds, clock, onChange }: WaveformProps) {
  const peaks = useMemo(() => Array.from(computePeaks(audio.samples, BARS)), [audio])
  const trackRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ grip: Grip; x: number; window: TimeWindow } | null>(null)
  const [active, setActive] = useState<Grip | null>(null)
  const total = Math.max(1, audio.durationMs)
  const left = (window.startMs / total) * 100
  const width = (window.durationMs / total) * 100

  useAnimationFrame((now) => {
    const head = headRef.current
    if (!head) return
    const elapsed = clock.elapsedMs(now, window.durationMs)
    head.style.transform = `translateX(${((window.startMs + elapsed) / total) * (trackRef.current?.clientWidth ?? 0)}px)`
    head.style.opacity = clock.player.playing ? '1' : '0'
  })

  const msPerPixel = () => total / Math.max(1, trackRef.current?.clientWidth ?? 1)

  const begin = (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation()
    const grip = (event.currentTarget.dataset.grip ?? 'move') as Grip
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { grip, x: event.clientX, window }
    setActive(grip)
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current
    if (!state) return
    const delta = (event.clientX - state.x) * msPerPixel()
    const origin = state.window
    if (state.grip === 'move') onChange(moveWindow(origin, delta, bounds))
    if (state.grip === 'start') onChange(resizeWindowStart(origin, origin.startMs + delta, bounds))
    if (state.grip === 'end') {
      onChange(resizeWindowEnd(origin, origin.startMs + origin.durationMs + delta, bounds))
    }
  }

  const end = () => {
    drag.current = null
    setActive(null)
  }

  const jump = (event: PointerEvent<HTMLDivElement>) => {
    const track = trackRef.current
    if (!track) return
    const x = event.clientX - track.getBoundingClientRect().left
    const center = x * msPerPixel()
    onChange(moveWindow(window, center - window.durationMs / 2 - window.startMs, bounds))
  }

  return (
    <div className={styles.root}>
      <div ref={trackRef} className={styles.track} onPointerDown={jump}>
        <div className={styles.bars} aria-hidden="true">
          {peaks.map((peak, index) => {
            const position = ((index + 0.5) / BARS) * 100
            const inside = position >= left && position <= left + width
            return (
              <motion.span
                key={index}
                className={styles.bar}
                data-inside={inside || undefined}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: Math.max(0.06, peak) }}
                transition={{ delay: index * 0.004, type: 'spring', stiffness: 300, damping: 26 }}
              />
            )
          })}
        </div>
        <motion.div
          className={styles.window}
          data-active={active ?? undefined}
          style={{ left: `${left}%`, width: `${width}%` }}
          data-grip="move"
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          role="slider"
          aria-label="trecho do som"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(window.startMs)}
          aria-valuetext={`${formatTime(window.startMs)} a ${formatTime(window.startMs + window.durationMs)}`}
          tabIndex={0}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 1000 : 100
            if (event.key === 'ArrowLeft') onChange(moveWindow(window, -step, bounds))
            if (event.key === 'ArrowRight') onChange(moveWindow(window, step, bounds))
          }}
        >
          <span
            className={styles.grip}
            data-side="start"
            data-grip="start"
            onPointerDown={begin}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          />
          <span
            className={styles.grip}
            data-side="end"
            data-grip="end"
            onPointerDown={begin}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          />
        </motion.div>
        <div ref={headRef} className={styles.head} aria-hidden="true" />
      </div>
      <div className={styles.times}>
        <span>{formatTime(window.startMs)}</span>
        <span className={styles.duration}>{(window.durationMs / 1000).toFixed(1)} s</span>
        <span>{formatTime(window.startMs + window.durationMs)}</span>
      </div>
    </div>
  )
}
