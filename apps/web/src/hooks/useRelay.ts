import { useCallback, useEffect, useRef, useState } from 'react'
import {
  closeRelayJob,
  createRelayJob,
  linkRelayJob,
  RelayFailure,
  watchRelayJob,
  type RelayErrorCode,
  type RelayEvent,
  type RelayMethod,
} from '../lib/relay'

export type RelayPhase =
  | { readonly phase: 'preparing' }
  | { readonly phase: 'ready' }
  | { readonly phase: 'linking' }
  | { readonly phase: 'qr'; readonly svg: string }
  | { readonly phase: 'code'; readonly code: string }
  | { readonly phase: 'sending'; readonly progress: number }
  | { readonly phase: 'sent' }
  | { readonly phase: 'error'; readonly code: RelayErrorCode }

function toPhase(event: RelayEvent): RelayPhase {
  switch (event.state) {
    case 'converting':
      return { phase: 'preparing' }
    case 'error':
      return { phase: 'error', code: event.code }
    case 'qr':
      return { phase: 'qr', svg: event.svg }
    case 'code':
      return { phase: 'code', code: event.code }
    case 'sending':
      return { phase: 'sending', progress: event.progress ?? 0 }
    default:
      return { phase: event.state }
  }
}

export interface Relay {
  readonly phase: RelayPhase
  link(method: RelayMethod): void
  restart(): void
}

export function useRelay(blob: Blob): Relay {
  const [phase, setPhase] = useState<RelayPhase>({ phase: 'preparing' })
  const [attempt, setAttempt] = useState(0)
  const job = useRef<string | null>(null)
  const pending = useRef<RelayMethod | null>(null)
  const linkAbort = useRef<AbortController | null>(null)

  const sendLink = useCallback((id: string, method: RelayMethod) => {
    linkAbort.current?.abort()
    const controller = new AbortController()
    linkAbort.current = controller
    setPhase({ phase: 'linking' })
    linkRelayJob(id, method, controller.signal).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setPhase({ phase: 'error', code: error instanceof RelayFailure ? error.code : 'network' })
    })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let stop: (() => void) | null = null
    let id: string | null = null
    createRelayJob(blob, controller.signal)
      .then((created) => {
        if (controller.signal.aborted) {
          closeRelayJob(created)
          return
        }
        id = created
        job.current = created
        stop = watchRelayJob(created, (event) => {
          setPhase((current) => (current.phase === 'sent' ? current : toPhase(event)))
        })
        if (pending.current) sendLink(created, pending.current)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setPhase({ phase: 'error', code: error instanceof RelayFailure ? error.code : 'network' })
      })
    return () => {
      controller.abort()
      linkAbort.current?.abort()
      stop?.()
      if (id) closeRelayJob(id)
      job.current = null
    }
  }, [blob, attempt, sendLink])

  const link = useCallback(
    (method: RelayMethod) => {
      pending.current = method
      if (job.current) sendLink(job.current, method)
    },
    [sendLink],
  )

  const restart = useCallback(() => {
    setPhase({ phase: 'preparing' })
    setAttempt((n) => n + 1)
  }, [])

  return { phase, link, restart }
}
