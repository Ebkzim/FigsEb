import { exportSticker, type ExportResult } from '@figseb/media'
import { useCallback, useEffect, useRef, useState } from 'react'
import { timelineOf, type ProjectState } from '../app/state'
import { isAbort, messageFor, reportError } from '../lib/messages'

export type ExportStatus = 'idle' | 'running' | 'done'

export interface Exporter {
  readonly status: ExportStatus
  readonly progress: number
  readonly result: ExportResult | null
  run(state: ProjectState, stillAtMs: number): Promise<void>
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
    async (state: ProjectState, stillAtMs: number) => {
      if (!state.visual) return
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      setStatus('running')
      setProgress(0)
      let last = 0
      try {
        const output = await exportSticker({
          format: state.format,
          visual: state.visual.source,
          crop: state.crop,
          timeline: timelineOf(state),
          window: state.window,
          audio: state.sound?.audio ?? null,
          matte: state.matte,
          stillAtMs,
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
        reportError(`export failed: ${state.format}`, error)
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
