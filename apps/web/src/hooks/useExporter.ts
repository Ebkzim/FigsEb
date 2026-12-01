import { exportSticker, type ExportRequest, type ExportResult } from '@figseb/media'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbort, messageFor, reportError } from '../lib/messages'

export type ExportStatus = 'idle' | 'running' | 'done'

export type ExportInput = Omit<ExportRequest, 'signal' | 'onProgress'>

export interface Exporter {
  readonly status: ExportStatus
  readonly progress: number
  readonly result: ExportResult | null
  run(request: ExportInput): Promise<void>
  cancel(): void
  clear(): void
}

export function useExporter(notify: (text: string) => void): Exporter {
  const [status, setStatus] = useState<ExportStatus>('idle')
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<ExportResult | null>(null)
  const controller = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    controller.current?.abort()
    controller.current = null
    setStatus('idle')
    setProgress(0)
  }, [])

  const clear = useCallback(() => {
    setResult(null)
    setStatus('idle')
    setProgress(0)
  }, [])

  const run = useCallback(
    async (input: ExportInput) => {
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      setStatus('running')
      setProgress(0)
      let last = 0
      try {
        const output = await exportSticker({
          ...input,
          signal: abort.signal,
          onProgress: (ratio) => {
            const now = performance.now()
            if (ratio >= 1 || now - last > 60) {
              last = now
              setProgress(ratio)
            }
          },
        })
        if (abort.signal.aborted) return
        setResult(output)
        setStatus('done')
      } catch (error) {
        if (abort.signal.aborted || isAbort(error)) return
        reportError(`export failed: ${input.format}`, error)
        notify(messageFor(error))
        setStatus('idle')
      } finally {
        if (controller.current === abort) controller.current = null
      }
    },
    [notify],
  )

  useEffect(() => () => controller.current?.abort(), [])

  return { status, progress, result, run, cancel, clear }
}
