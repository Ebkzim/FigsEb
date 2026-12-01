import { formatTime, LIMITS } from '@figseb/core'
import { MicRecorder, type Recording } from '@figseb/media'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import { messageFor } from '../../lib/messages'
import { Button } from '../../ui/Button'
import { rise } from '../../ui/motion'
import styles from './Recorder.module.css'

const METER = 24

interface RecorderProps {
  readonly onDone: (recording: Recording) => void
  readonly onCancel: () => void
  readonly onError: (text: string) => void
}

export function Recorder({ onDone, onCancel, onError }: RecorderProps) {
  const recorder = useRef<MicRecorder | null>(null)
  const levels = useRef<number[]>(new Array<number>(METER).fill(0))
  const meter = useRef<HTMLDivElement>(null)
  const [elapsed, setElapsed] = useState(0)
  const [live, setLive] = useState(false)
  const handlers = useRef({ onDone, onCancel, onError })

  useEffect(() => {
    handlers.current = { onDone, onCancel, onError }
  })

  const finish = async () => {
    const current = recorder.current
    if (!current) return
    recorder.current = null
    setLive(false)
    try {
      handlers.current.onDone(await current.stop())
    } catch (error) {
      handlers.current.onError(messageFor(error))
      handlers.current.onCancel()
    }
  }
  const finishRef = useRef(finish)
  useEffect(() => {
    finishRef.current = finish
  })

  useEffect(() => {
    const mic = new MicRecorder()
    recorder.current = mic
    let alive = true
    mic
      .start(() => void finishRef.current())
      .then(() => alive && setLive(true))
      .catch((error: unknown) => {
        if (!alive) return
        handlers.current.onError(messageFor(error))
        handlers.current.onCancel()
      })
    return () => {
      alive = false
      mic.cancel()
    }
  }, [])

  useAnimationFrame(() => {
    const mic = recorder.current
    if (!mic) return
    setElapsed(Math.floor(mic.elapsedMs / 100) * 100)
    levels.current = [...levels.current.slice(1), mic.level()]
    const bars = meter.current?.children
    if (!bars) return
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i] as HTMLElement
      bar.style.transform = `scaleY(${Math.max(0.08, levels.current[i] ?? 0)})`
    }
  }, live)

  return (
    <motion.div className={styles.root} variants={rise} initial="hidden" animate="show" exit="exit">
      <span className={styles.dot} data-live={live || undefined} />
      <div ref={meter} className={styles.meter} aria-hidden="true">
        {Array.from({ length: METER }, (_, index) => (
          <span key={index} className={styles.level} />
        ))}
      </div>
      <span className={styles.time}>
        {formatTime(elapsed)}
        <span className={styles.limit}> / {formatTime(LIMITS.recordMaxMs)}</span>
      </span>
      <Button variant="icon" icon="close" aria-label="cancelar gravação" onClick={onCancel} />
      <Button variant="primary" icon="stop" disabled={!live} onClick={() => void finish()}>
        parar
      </Button>
    </motion.div>
  )
}
