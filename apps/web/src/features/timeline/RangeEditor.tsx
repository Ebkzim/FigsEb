import {
  formatTime,
  moveWindow,
  resizeWindowEnd,
  resizeWindowStart,
  type TimeWindow,
  type WindowBounds,
} from '@figseb/core'
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useAnimationFrame } from '../../hooks/useAnimationFrame'
import { resolveSpan, spanLength, type Span } from './span'
import styles from './RangeEditor.module.css'

type Grip = 'move' | 'start' | 'end'

interface RangeEditorProps {
  readonly label: string
  readonly totalMs: number
  readonly window: TimeWindow
  readonly bounds: WindowBounds
  readonly resizable: boolean
  readonly onChange: (window: TimeWindow) => void
  readonly playhead: () => number | null
  readonly lanes: (span: Span) => ReactNode
}

export function RangeEditor(props: RangeEditorProps) {
  const { totalMs, window, bounds, resizable, onChange } = props
  const trackRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ grip: Grip; x: number; window: TimeWindow } | null>(null)
  const scroll = useRef<{ x: number; anchor: number } | null>(null)
  const [active, setActive] = useState<Grip | null>(null)
  const [anchor, setAnchor] = useState(0)
  const length = spanLength(totalMs, bounds.maxMs)
  const resolved = resolveSpan(totalMs, length, anchor, window)
  const span = useMemo<Span>(
    () => ({ startMs: resolved.startMs, endMs: resolved.endMs }),
    [resolved.startMs, resolved.endMs],
  )
  const spanMs = Math.max(1, span.endMs - span.startMs)
  const pct = (ms: number) => ((ms - span.startMs) / spanMs) * 100
  const left = pct(window.startMs)
  const width = (window.durationMs / spanMs) * 100
  const zoomed = length < totalMs

  useAnimationFrame(() => {
    const head = headRef.current
    const track = trackRef.current
    if (!head || !track) return
    const at = props.playhead()
    const visible = at !== null && at >= span.startMs && at <= span.endMs
    head.style.opacity = visible ? '1' : '0'
    if (visible)
      head.style.transform = `translateX(${((at - span.startMs) / spanMs) * track.clientWidth}px)`
  })

  const msPerPixel = () => spanMs / Math.max(1, trackRef.current?.clientWidth ?? 1)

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
    else if (state.grip === 'start')
      onChange(resizeWindowStart(origin, origin.startMs + delta, bounds))
    else onChange(resizeWindowEnd(origin, origin.startMs + origin.durationMs + delta, bounds))
  }

  const end = () => {
    if (drag.current) setAnchor(span.startMs)
    drag.current = null
    setActive(null)
  }

  const jump = (event: PointerEvent<HTMLDivElement>) => {
    const track = trackRef.current
    if (!track) return
    const at = span.startMs + (event.clientX - track.getBoundingClientRect().left) * msPerPixel()
    setAnchor(span.startMs)
    onChange(moveWindow(window, at - window.durationMs / 2 - window.startMs, bounds))
  }

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 1000 : 100
    if (event.key === 'ArrowLeft') onChange(moveWindow(window, -step, bounds))
    if (event.key === 'ArrowRight') onChange(moveWindow(window, step, bounds))
  }

  const scrollStart = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    scroll.current = { x: event.clientX, anchor: span.startMs }
  }

  const scrollMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = scroll.current
    if (!state) return
    const perPixel = totalMs / Math.max(1, event.currentTarget.clientWidth)
    setAnchor(state.anchor + (event.clientX - state.x) * perPixel)
  }

  return (
    <div className={styles.root}>
      <div ref={trackRef} className={styles.track} onPointerDown={jump}>
        <div className={styles.lanes}>{props.lanes(span)}</div>
        <div className={styles.shade} style={{ left: 0, width: `${Math.max(0, left)}%` }} />
        <div className={styles.shade} style={{ left: `${left + width}%`, right: 0 }} />
        <div
          className={styles.window}
          data-active={active ?? undefined}
          data-grip="move"
          style={{ left: `${left}%`, width: `${width}%` }}
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onKeyDown={keys}
          role="slider"
          tabIndex={0}
          aria-label={props.label}
          aria-valuemin={0}
          aria-valuemax={Math.round(totalMs)}
          aria-valuenow={Math.round(window.startMs)}
          aria-valuetext={`${formatTime(window.startMs)} a ${formatTime(window.startMs + window.durationMs)}`}
        >
          {resizable && (
            <>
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
            </>
          )}
        </div>
        <div ref={headRef} className={styles.head} aria-hidden="true" />
      </div>
      {zoomed && (
        <div
          className={styles.overview}
          onPointerDown={scrollStart}
          onPointerMove={scrollMove}
          onPointerUp={() => (scroll.current = null)}
          onPointerCancel={() => (scroll.current = null)}
          aria-hidden="true"
        >
          <span
            className={styles.view}
            style={{
              left: `${(span.startMs / totalMs) * 100}%`,
              width: `${(spanMs / totalMs) * 100}%`,
            }}
          />
          <span
            className={styles.mark}
            style={{
              left: `${(window.startMs / totalMs) * 100}%`,
              width: `max(2px, ${(window.durationMs / totalMs) * 100}%)`,
            }}
          />
        </div>
      )}
      <div className={styles.times}>
        <span>{formatTime(window.startMs)}</span>
        <span className={styles.duration}>{(window.durationMs / 1000).toFixed(1)} s</span>
        <span>{formatTime(window.startMs + window.durationMs)}</span>
      </div>
    </div>
  )
}
