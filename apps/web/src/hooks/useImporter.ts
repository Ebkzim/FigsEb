import { FigsError, toFigsError } from '@figseb/core'
import { decodeAudio, inspectFile, loadAudio, loadVisual, type Inspected } from '@figseb/media'
import { useCallback, useRef, useState, type Dispatch } from 'react'
import type { ProjectAction, SoundOrigin, Visual } from '../app/state'
import { isAbort, messageFor, reportError } from '../lib/messages'

export type ImportTarget = 'auto' | 'visual' | 'sound'
export type Busy = 'visual' | 'sound' | null

export interface Importer {
  readonly busy: Busy
  importFiles(files: readonly File[], target?: ImportTarget): Promise<void>
  importSound(blob: Blob, name: string, origin: SoundOrigin): Promise<void>
}

export function useImporter(
  dispatch: Dispatch<ProjectAction>,
  notify: (text: string) => void,
): Importer {
  const [visualBusy, setVisualBusy] = useState(false)
  const [soundLoads, setSoundLoads] = useState(0)
  const visualToken = useRef(0)
  const soundToken = useRef(0)
  const busy: Busy = visualBusy ? 'visual' : soundLoads > 0 ? 'sound' : null
  const track = useCallback(async <T>(work: () => Promise<T>): Promise<T> => {
    setSoundLoads((n) => n + 1)
    try {
      return await work()
    } finally {
      setSoundLoads((n) => n - 1)
    }
  }, [])

  const fail = useCallback(
    (context: string, error: unknown) => {
      if (isAbort(error)) return
      reportError(context, error)
      notify(messageFor(error))
    },
    [notify],
  )

  const importSound = useCallback(
    async (blob: Blob, name: string, origin: SoundOrigin) => {
      const id = ++soundToken.current
      await track(async () => {
        try {
          const file = origin === 'mic' ? null : await inspectFile(blob, name)
          if (file?.media.category === 'image') throw new FigsError('unsupported-format')
          const audio = file ? await loadAudio(file) : await decodeAudio(blob)
          if (id === soundToken.current) dispatch({ type: 'sound', sound: { audio, name, origin } })
        } catch (error) {
          if (id === soundToken.current) fail(`sound import failed: ${name}`, error)
        }
      })
    },
    [dispatch, fail, track],
  )

  const loadVisualAudio = useCallback(
    async (id: number, inspected: Inspected) => {
      await track(async () => {
        try {
          const audio = await loadAudio(inspected)
          if (id === visualToken.current) dispatch({ type: 'visual-audio', audio })
        } catch (error) {
          if (id === visualToken.current) fail(`video audio failed: ${inspected.name}`, error)
        }
      })
    },
    [dispatch, fail, track],
  )

  const importVisual = useCallback(
    async (file: File) => {
      const id = ++visualToken.current
      setVisualBusy(true)
      try {
        const inspected = await inspectFile(file, file.name)
        const source = await loadVisual(inspected)
        if (id !== visualToken.current) {
          source.dispose()
          return
        }
        const visual: Visual = { source, blob: file, name: file.name }
        dispatch({ type: 'visual', visual })
        setVisualBusy(false)
        if (source.hasAudio) await loadVisualAudio(id, inspected)
      } catch (error) {
        if (id !== visualToken.current) return
        setVisualBusy(false)
        if (toFigsError(error, 'decode-failed').code === 'no-video-track') {
          await importSound(file, file.name, 'file')
          return
        }
        fail(`visual import failed: ${file.name}`, error)
      }
    },
    [dispatch, fail, importSound, loadVisualAudio],
  )

  const importFiles = useCallback(
    async (files: readonly File[], target: ImportTarget = 'auto') => {
      const [file] = files
      if (!file) return
      if (target === 'sound') return importSound(file, file.name, 'file')
      if (target === 'visual') return importVisual(file)
      try {
        const inspected = await inspectFile(file, file.name)
        if (inspected.media.category === 'audio') return importSound(file, file.name, 'file')
        return importVisual(file)
      } catch (error) {
        fail(`file rejected: ${file.name}`, error)
      }
    },
    [fail, importSound, importVisual],
  )

  return { busy, importFiles, importSound }
}
