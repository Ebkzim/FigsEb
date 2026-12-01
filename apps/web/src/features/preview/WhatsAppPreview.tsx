import type { Crop } from '@figseb/core'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useRef, useState } from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import { useSounding } from '../../hooks/useClock'
import type { LazyClip } from '../../lib/clip'
import type { PreviewClock } from '../../lib/clock'
import { rise } from '../../ui/motion'
import { paintSource } from '../stage/draw'
import type { FrameSource } from '../stage/useFrameSource'
import styles from './WhatsAppPreview.module.css'

interface WhatsAppPreviewProps {
  readonly frames: FrameSource
  readonly crop: Crop
  readonly matte: string | null
  readonly clock: PreviewClock
  readonly clip: LazyClip | null
  readonly paused: boolean
}

function clockLabel(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function SpeakerIcon({ on }: { readonly on: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3.5 9.2h3.6L12 5v14l-4.9-4.2H3.5z" />
      {on ? (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"
        />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          d="M3 3l18 18"
        />
      )}
    </svg>
  )
}

function ForwardIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M14 4.5l7 7-7 7v-4.2c-5.3 0-8.6 1.6-11 5.2 1-5.4 4.2-10.1 11-11z"
      />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.5 12.5l4.5 4.5L19.5 6.5"
      />
    </svg>
  )
}

export const WhatsAppPreview = memo(function WhatsAppPreview({
  frames,
  crop,
  matte,
  clock,
  clip,
  paused,
}: WhatsAppPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cropRef = useRef(crop)
  const sounding = useSounding(clock)
  const [stamp, setStamp] = useState(clockLabel)

  useEffect(() => {
    cropRef.current = crop
  }, [crop])

  useEffect(() => {
    const timer = setInterval(() => setStamp(clockLabel()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useAnimationFrame((now) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const side = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))
    if (side > 0 && canvas.width !== side) {
      canvas.width = side
      canvas.height = side
    }
    const image = frames.at(now)
    if (!image) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (matte) {
      ctx.fillStyle = matte
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    paintSource(ctx, canvas.width, image, frames.visual.source, cropRef.current)
  }, !paused)

  const toggle = () => {
    if (!clip) return
    if (sounding) clock.mute()
    else void clock.unmute(clip.get())
  }

  return (
    <motion.section className={styles.section} variants={rise} aria-label="prévia no whatsapp">
      <span className={styles.label}>no whatsapp</span>
      <div className={styles.chat}>
        <div className={styles.row}>
          <span className={styles.forward} aria-hidden="true">
            <ForwardIcon />
          </span>
          <div className={styles.message}>
            <div className={styles.sticker}>
              <canvas ref={canvasRef} className={styles.canvas} />
              <AnimatePresence>
                {clip && (
                  <motion.button
                    type="button"
                    className={styles.badge}
                    aria-label={sounding ? 'silenciar figurinha' : 'ouvir figurinha'}
                    aria-pressed={sounding}
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={toggle}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={sounding ? 'on' : 'off'}
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.12 }}
                      >
                        <SpeakerIcon on={sounding} />
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
            <span className={styles.meta}>
              {stamp}
              <CheckIcon />
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  )
})
