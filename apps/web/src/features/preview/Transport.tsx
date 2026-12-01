import { formatTime } from '@figseb/core'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useRef, type PointerEvent } from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import { useSounding } from '../../hooks/useClock'
import type { LazyClip } from '../../lib/clip'
import type { PreviewClock } from '../../lib/clock'
import { Icon } from '../../ui/Icon'
import styles from './Transport.module.css'

interface TransportProps {
  readonly clock: PreviewClock
  readonly durationMs: number
  readonly clip: LazyClip | null
}

export const Transport = memo(function Transport({ clock, durationMs, clip }: TransportProps) {
  const sounding = useSounding(clock)
  const fill = useRef<HTMLSpanElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const seeking = useRef(false)

  useAnimationFrame(() => {
    const elapsed = clock.elapsedMs()
    if (fill.current) {
      fill.current.style.transform = `scaleX(${durationMs > 0 ? elapsed / durationMs : 0})`
    }
    if (time.current) time.current.textContent = formatTime(elapsed)
  }, durationMs > 0)

  const seekTo = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    void clock.seek(ratio * durationMs, clock.sounding && clip ? clip.get() : null)
  }

  const toggle = () => {
    if (!clip) return
    if (sounding) clock.mute()
    else void clock.unmute(clip.get())
  }

  if (durationMs <= 0) return null

  return (
    <div className={styles.transport}>
      <motion.button
        type="button"
        className={styles.play}
        disabled={!clip}
        aria-label={sounding ? 'pausar som' : 'ouvir'}
        whileHover={clip ? { scale: 1.06 } : {}}
        whileTap={clip ? { scale: 0.9 } : {}}
        onClick={toggle}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={sounding ? 'pause' : 'play'}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.14 }}
          >
            <Icon name={sounding ? 'pause' : 'play'} size={14} />
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <div
        className={styles.bar}
        role="slider"
        aria-label="posição"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs)}
        tabIndex={0}
        onPointerDown={(event) => {
          seeking.current = true
          event.currentTarget.setPointerCapture(event.pointerId)
          seekTo(event)
        }}
        onPointerMove={(event) => {
          if (seeking.current) seekTo(event)
        }}
        onPointerUp={() => {
          seeking.current = false
        }}
        onPointerCancel={() => {
          seeking.current = false
        }}
      >
        <span ref={fill} className={styles.fill} />
      </div>
      <span className={styles.time}>
        <span ref={time}>0:00.0</span>
        <span className={styles.total}> / {formatTime(durationMs)}</span>
      </span>
    </div>
  )
})
