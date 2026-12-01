import { FigsError, toFigsError } from '@figseb/core'
import { decodeAudio, inspectFile, loadAudio, loadVisual } from '@figseb/media'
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
  hasSound: boolean,
  notify: (text: string) => void,
): Importer {
  const [busy, setBusy] = useState<Busy>(null)
  const token = useRef(0)

  const importSound = useCallback(
    async (blob: Blob, name: string, origin: SoundOrigin) => {
      const id = ++token.current
      setBusy('sound')
      try {
        const file = origin === 'mic' ? null : await inspectFile(blob, name)
        if (file?.media.category === 'image') throw new FigsError('unsupported-format')
        const audio = file ? await loadAudio(file) : await decodeAudio(blob)
        if (id === token.current) dispatch({ type: 'sound', sound: { audio, name, origin } })
      } catch (error) {
        if (id === token.current && !isAbort(error)) {
          reportError(`sound import failed: ${name}`, error)
          notify(messageFor(error))
        }
      } finally {
        if (id === token.current) setBusy(null)
      }
    },
    [dispatch, notify],
  )

  const importVisual = useCallback(
    async (file: File, autoSound: boolean) => {
      const id = ++token.current
      setBusy('visual')
      try {
        const inspected = await inspectFile(file, file.name)
        const source = await loadVisual(inspected)
        if (id !== token.current) {
          source.dispose()
          return
        }
        const visual: Visual = { source, blob: file, name: file.name }
        dispatch({ type: 'visual', visual })
        setBusy(null)
        if (autoSound && source.hasAudio) await importSound(file, file.name, 'visual')
      } catch (error) {
        if (id !== token.current) return
        setBusy(null)
        if (toFigsError(error, 'decode-failed').code === 'no-video-track') {
          await importSound(file, file.name, 'file')
          return
        }
        reportError(`visual import failed: ${file.name}`, error)
        notify(messageFor(error))
      }
    },
    [dispatch, importSound, notify],
  )

  const importFiles = useCallback(
    async (files: readonly File[], target: ImportTarget = 'auto') => {
      const [file] = files
      if (!file) return
      if (target === 'sound') return importSound(file, file.name, 'file')
      if (target === 'visual') return importVisual(file, !hasSound)
      try {
        const inspected = await inspectFile(file, file.name)
        if (inspected.media.category === 'audio') return importSound(file, file.name, 'file')
        return importVisual(file, !hasSound)
      } catch (error) {
        reportError(`file rejected: ${file.name}`, error)
        notify(messageFor(error))
      }
    },
    [hasSound, importSound, importVisual, notify],
  )

  return { busy, importFiles, importSound }
}
