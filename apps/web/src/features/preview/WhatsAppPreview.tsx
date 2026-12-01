import type { Crop } from '@figseb/core'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useRef, useState } from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import { useSounding } from '../../hooks/useClock'
import type { LazyClip } from '../../lib/clip'
import type { PreviewClock } from '../../lib/clock'
import { Icon } from '../../ui/Icon'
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
  return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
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
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.88 }}
                  onClick={toggle}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={sounding ? 'on' : 'off'}
                      initial={{ opacity: 0, rotate: -20 }}
                      animate={{ opacity: 1, rotate: 0 }}
                      exit={{ opacity: 0, rotate: 20 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Icon name={sounding ? 'volume' : 'mute'} size={13} />
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
              )}
            </AnimatePresence>
            <span className={styles.meta}>
              {stamp}
              <Icon name="checks" size={14} />
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  )
})
