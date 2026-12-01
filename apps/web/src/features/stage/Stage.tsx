import {
  clampZoom,
  panCrop,
  visualTimeAt,
  zoomCrop,
  type Crop,
  type Timeline,
  type TimeWindow,
} from '@figseb/core'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type { Visual } from '../../app/state'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import type { PreviewClock } from '../../lib/clock'
import { ease } from '../../ui/motion'
import { cssVar, paintChecker, paintSource } from './draw'
import { syncVideo, useVideoElement, videoFailed } from './useVideoElement'
import styles from './Stage.module.css'

interface StageProps {
  readonly visual: Visual
  readonly crop: Crop
  readonly timeline: Timeline
  readonly window: TimeWindow
  readonly clock: PreviewClock
  readonly matte: string | null
  readonly paused: boolean
  readonly onCrop: (crop: Crop) => void
}

const DRIFT_MS = 180

export function Stage({
  visual,
  crop,
  timeline,
  window,
  clock,
  matte,
  paused,
  onCrop,
}: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const cropRef = useRef(crop)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [touched, setTouched] = useState(false)
  const { source } = visual
  const video = useVideoElement(source.kind === 'video' ? visual.blob : null)
  const videoSince = useRef(0)

  useEffect(() => {
    cropRef.current = crop
  }, [crop])

  useEffect(() => {
    videoSince.current = performance.now()
    if (paused) video?.pause()
  }, [video, paused])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const side = Math.round(entry.contentRect.width * Math.min(2, devicePixelRatio || 1))
      canvas.width = side
      canvas.height = side
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const current = cropRef.current
      const zoom = clampZoom(current.zoom * Math.exp(-event.deltaY * 0.0016))
      onCrop(zoomCrop(current, source, zoom))
      setTouched(true)
    }
    frame.addEventListener('wheel', onWheel, { passive: false })
    return () => frame.removeEventListener('wheel', onWheel)
  }, [onCrop, source])

  useAnimationFrame((now) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || canvas.width === 0) return
    const elapsed = clock.elapsedMs(now, window.durationMs)
    const at = visualTimeAt(elapsed, window.startMs, timeline, source.durationMs)
    const image =
      !video || videoFailed(video, videoSince.current, now)
        ? source.frameAt(at)
        : syncVideo(video, at, DRIFT_MS)
          ? video
          : source.poster()
    const side = canvas.width
    if (matte) {
      ctx.fillStyle = matte
      ctx.fillRect(0, 0, side, side)
    } else if (source.hasAlpha) {
      paintChecker(ctx, side, cssVar('--surface'), cssVar('--checker'))
    } else {
      ctx.clearRect(0, 0, side, side)
    }
    if (image) paintSource(ctx, side, image, source, cropRef.current)
  }, !paused)

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      if (a && b)
        pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: cropRef.current.zoom }
    }
    setDragging(true)
    setTouched(true)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId)
    if (!previous) return
    const point = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, point)
    const viewport = event.currentTarget.clientWidth
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.distance)
      onCrop(zoomCrop(cropRef.current, source, pinch.current.zoom * ratio))
      return
    }
    onCrop(panCrop(cropRef.current, source, point.x - previous.x, point.y - previous.y, viewport))
  }

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) setDragging(false)
  }

  return (
    <motion.div
      ref={frameRef}
      className={styles.frame}
      data-dragging={dragging || undefined}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={ease}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onCrop({ x: 0.5, y: 0.5, zoom: 1 })}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="prévia da figurinha"
        role="img"
      />
      <motion.span
        className={styles.hint}
        initial={{ opacity: 0 }}
        animate={{ opacity: touched ? 0 : 1 }}
        transition={{ delay: touched ? 0 : 0.8, duration: 0.4 }}
      >
        arraste para ajustar
      </motion.span>
    </motion.div>
  )
}
