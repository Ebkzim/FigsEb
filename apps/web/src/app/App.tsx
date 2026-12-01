import { exportableFormats, visualTimeAt } from '@figseb/core'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ResultSheet } from '../features/export/ResultSheet'
import { DropOverlay } from '../features/stage/DropOverlay'
import { Dropzone } from '../features/stage/Dropzone'
import { useCapabilities } from '../hooks/useCapabilities'
import { useExporter } from '../hooks/useExporter'
import { useFileDrop } from '../hooks/useFileDrop'
import { useImporter } from '../hooks/useImporter'
import { useProject } from '../hooks/useProject'
import { useToasts } from '../hooks/useToasts'
import { lazyClip } from '../lib/clip'
import { PreviewClock } from '../lib/clock'
import { pickFiles, SOUND_ACCEPT, VISUAL_ACCEPT } from '../lib/files'
import { Button } from '../ui/Button'
import { Toasts } from '../ui/Toasts'
import { Wordmark } from '../ui/Wordmark'
import { Editor } from './Editor'
import { audioFor, compositionOf } from './state'
import styles from './App.module.css'

const RESYNC_DELAY_MS = 120

export function App() {
  const [state, dispatch] = useProject()
  const { toasts, notify, dismiss } = useToasts()
  const capabilities = useCapabilities()
  const importer = useImporter(dispatch, notify)
  const exporter = useExporter(notify)
  const [clock] = useState(() => new PreviewClock())
  const dragging = useFileDrop((files) => void importer.importFiles(files))

  const { visual } = state
  const composition = useMemo(() => compositionOf(state), [state])
  const formats = exportableFormats(composition)
  const source = audioFor(state, composition)
  const clipStart = composition.audio?.window.startMs ?? 0
  const clip = useMemo(
    () =>
      source && composition.durationMs > 0
        ? lazyClip(source, { startMs: clipStart, durationMs: composition.durationMs })
        : null,
    [source, clipStart, composition.durationMs],
  )

  useEffect(() => () => clock.dispose(), [clock])

  useEffect(() => {
    clock.setDuration(composition.durationMs)
  }, [clock, composition.durationMs])

  useEffect(() => {
    if (!clock.sounding) return
    if (!clip) {
      clock.mute()
      return
    }
    const timer = setTimeout(() => void clock.unmute(clip.get()), RESYNC_DELAY_MS)
    return () => clearTimeout(timer)
  }, [clock, clip])

  useEffect(() => {
    if (capabilities[state.format]) return
    const fallback = formats.find((format) => capabilities[format])
    if (fallback && fallback !== state.format) dispatch({ type: 'format', format: fallback })
  }, [capabilities, dispatch, formats, state.format])

  const toggleSound = useCallback(() => {
    if (clock.sounding) clock.mute()
    else if (clip) void clock.unmute(clip.get())
  }, [clock, clip])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return
      const target = event.target as HTMLElement | null
      if (target?.closest('button, input, [role="slider"], [role="dialog"]')) return
      event.preventDefault()
      toggleSound()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [toggleSound])

  const reset = () => {
    clock.restart()
    exporter.cancel()
    exporter.clear()
    dispatch({ type: 'reset' })
  }

  const pickVisual = async () => {
    const files = await pickFiles(VISUAL_ACCEPT)
    if (files.length > 0) await importer.importFiles(files, 'visual')
  }

  const pickSound = async () => {
    const files = await pickFiles(SOUND_ACCEPT)
    if (files.length > 0) await importer.importFiles(files, 'sound')
  }

  const generate = () => {
    if (!visual) return
    clock.mute()
    void exporter.run({
      format: state.format,
      visual: visual.source,
      crop: state.crop,
      durationMs: composition.durationMs,
      visualAt: (elapsed) => visualTimeAt(composition, elapsed),
      audio: state.format === 'webp' || !clip ? null : clip.get(),
      matte: state.matte,
      stillAtMs: visualTimeAt(composition, 0),
    })
  }

  const exportReady =
    visual !== null &&
    formats.includes(state.format) &&
    capabilities[state.format] &&
    importer.busy === null

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.app}>
        <header className={styles.header}>
          <Wordmark />
          <AnimatePresence>
            {visual && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
              >
                <Button variant="icon" icon="reset" aria-label="começar de novo" onClick={reset} />
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main className={styles.main}>
          <AnimatePresence mode="wait">
            {!visual ? (
              <motion.div key="empty" className={styles.empty} exit={{ opacity: 0, scale: 0.98 }}>
                <Dropzone
                  busy={importer.busy !== null}
                  soundName={state.sound?.name ?? null}
                  onPick={() => void pickVisual()}
                />
              </motion.div>
            ) : (
              <Editor
                key="editor"
                state={state}
                visual={visual}
                composition={composition}
                clip={clip}
                clock={clock}
                capabilities={capabilities}
                formats={formats}
                busy={importer.busy}
                exporter={exporter}
                exportReady={exportReady}
                dispatch={dispatch}
                onPickVisual={() => void pickVisual()}
                onPickSound={() => void pickSound()}
                onRecorded={(recording) =>
                  void importer.importSound(recording.blob, 'gravação', 'mic')
                }
                onGenerate={generate}
                onError={notify}
              />
            )}
          </AnimatePresence>
        </main>

        <DropOverlay visible={dragging} />
        <AnimatePresence>
          {exporter.result && visual && (
            <ResultSheet
              result={exporter.result}
              sourceName={visual.name}
              onClose={exporter.clear}
            />
          )}
        </AnimatePresence>
        <Toasts toasts={toasts} onDismiss={dismiss} />
      </div>
    </MotionConfig>
  )
}
