import type { VisualSource } from '@figseb/media'
import { memo, useEffect, useRef, useState } from 'react'
import type { Span } from './span'
import styles from './Lanes.module.css'

interface FilmLaneProps {
  readonly source: VisualSource
  readonly span: Span
  readonly height: number
}

const SETTLE_MS = 120

export const FilmLane = memo(function FilmLane({ source, span, height }: FilmLaneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry?.contentRect.width ?? 0)),
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || width === 0) return
    let alive = true
    const timer = setTimeout(async () => {
      const ratio = Math.min(2, devicePixelRatio || 1)
      const tileHeight = Math.round(height * ratio)
      const tileWidth = Math.max(
        1,
        Math.round(tileHeight * (source.width / Math.max(1, source.height))),
      )
      const count = Math.max(1, Math.ceil((width * ratio) / tileWidth))
      const spanMs = span.endMs - span.startMs
      const times = Array.from(
        { length: count },
        (_, i) => span.startMs + ((i + 0.5) / count) * Math.max(0, spanMs - 1),
      )
      const tiles = await source.thumbnails(times, tileHeight).catch(() => [])
      const ctx = canvas.getContext('2d')
      if (!alive || !ctx) {
        tiles.forEach((tile) => tile.close())
        return
      }
      canvas.width = Math.round(width * ratio)
      canvas.height = tileHeight
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      tiles.forEach((tile, i) => ctx.drawImage(tile, i * tileWidth, 0, tileWidth, tileHeight))
      tiles.forEach((tile) => tile.close())
      setReady(true)
    }, SETTLE_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [source, span.startMs, span.endMs, width, height])

  return (
    <canvas
      ref={canvasRef}
      className={styles.film}
      data-ready={ready || undefined}
      style={{ height }}
      aria-hidden="true"
    />
  )
})
