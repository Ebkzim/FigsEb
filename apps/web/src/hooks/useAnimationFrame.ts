import { useEffect, useRef } from 'react'

export function useAnimationFrame(callback: (now: number) => void, active = true): void {
  const ref = useRef(callback)
  useEffect(() => {
    ref.current = callback
  })
  useEffect(() => {
    if (!active) return
    let frame = 0
    const tick = (now: number) => {
      ref.current(now)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active])
}
