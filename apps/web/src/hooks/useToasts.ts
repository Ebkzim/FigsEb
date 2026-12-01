import { useCallback, useEffect, useRef, useState } from 'react'

export interface Toast {
  readonly id: number
  readonly text: string
}

export function useToasts(ttlMs = 3200): {
  toasts: readonly Toast[]
  notify: (text: string) => void
  dismiss: (id: number) => void
} {
  const [toasts, setToasts] = useState<readonly Toast[]>([])
  const counter = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (text: string) => {
      counter.current += 1
      const id = counter.current
      setToasts((current) =>
        [...current.filter((toast) => toast.text !== text), { id, text }].slice(-3),
      )
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), ttlMs),
      )
    },
    [dismiss, ttlMs],
  )

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((timer) => clearTimeout(timer))
  }, [])

  return { toasts, notify, dismiss }
}
