import { exportableFormats, visualTimeAt, zoomCrop } from '@figseb/core'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { ExportPanel } from '../features/export/ExportPanel'
import { ResultSheet } from '../features/export/ResultSheet'
import { SoundPanel } from '../features/sound/SoundPanel'
import { DropOverlay } from '../features/stage/DropOverlay'
import { Dropzone } from '../features/stage/Dropzone'
import { Stage } from '../features/stage/Stage'
import { ZoomBar } from '../features/stage/ZoomBar'
import { useCapabilities } from '../hooks/useCapabilities'
import { useExporter } from '../hooks/useExporter'
import { useFileDrop } from '../hooks/useFileDrop'
import { useImporter } from '../hooks/useImporter'
import { useProject } from '../hooks/useProject'
import { useToasts } from '../hooks/useToasts'
import { PreviewClock } from '../lib/clock'
import { pickFiles, SOUND_ACCEPT, VISUAL_ACCEPT } from '../lib/files'
import { Button } from '../ui/Button'
import { rise, stagger } from '../ui/motion'
import { Toasts } from '../ui/Toasts'
import { Wordmark } from '../ui/Wordmark'
import { boundsOf, timelineOf } from './state'
import styles from './App.module.css'

export function App() {
  const [state, dispatch] = useProject()
  const { toasts, notify, dismiss } = useToasts()
  const capabilities = useCapabilities()
  const importer = useImporter(dispatch, state.sound !== null, notify)
  const exporter = useExporter(notify)
  const [clock] = useState(() => new PreviewClock())
  const [active, setActive] = useState<{
    sound: unknown
    startMs: number
    durationMs: number
  } | null>(null)
  const dragging = useFileDrop((files) => void importer.importFiles(files))

  const { visual, sound, window } = state
  const timeline = timelineOf(state)
  const bounds = boundsOf(state)
  const formats = exportableFormats(timeline)
  const showMatte = state.format === 'mp4' && visual?.source.hasAlpha === true
  const playing =
    active !== null &&
    active.sound === sound &&
    active.startMs === window.startMs &&
    active.durationMs === window.durationMs

  useEffect(() => () => clock.dispose(), [clock])

  useEffect(() => {
    clock.player.stop()
    clock.restart()
  }, [clock, sound, window.startMs, window.durationMs])

  useEffect(() => {
    if (capabilities[state.format]) return
    const fallback = formats.find((format) => capabilities[format])
    if (fallback && fallback !== state.format) dispatch({ type: 'format', format: fallback })
  }, [capabilities, dispatch, formats, state.format])

  const togglePlay = useCallback(async () => {
    if (!sound) return
    if (clock.player.playing) {
      clock.player.stop()
      clock.restart()
      setActive(null)
      return
    }
    await clock.player.play(sound.audio, window)
    setActive({ sound, startMs: window.startMs, durationMs: window.durationMs })
  }, [clock, sound, window])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return
      const target = event.target as HTMLElement | null
      if (target?.closest('button, input, [role="slider"], [role="dialog"]')) return
      event.preventDefault()
      void togglePlay()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [togglePlay])

  const reset = () => {
    clock.player.stop()
    setActive(null)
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
    clock.player.stop()
    setActive(null)
    const stillAt = visual ? visualTimeAt(0, window.startMs, timeline, visual.source.durationMs) : 0
    void exporter.run(state, stillAt)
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
                  soundName={sound?.name ?? null}
                  onPick={() => void pickVisual()}
                />
              </motion.div>
            ) : (
              <motion.div
                key="editor"
                className={styles.editor}
                variants={stagger}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
              >
                <motion.div className={styles.stage} variants={rise}>
                  <Stage
                    visual={visual}
                    crop={state.crop}
                    timeline={timeline}
                    window={window}
                    clock={clock}
                    matte={showMatte ? state.matte : null}
                    paused={exporter.status === 'running'}
                    onCrop={(crop) => dispatch({ type: 'crop', crop })}
                  />
                  <div className={styles.tools}>
                    <ZoomBar
                      zoom={state.crop.zoom}
                      onZoom={(zoom) =>
                        dispatch({ type: 'crop', crop: zoomCrop(state.crop, visual.source, zoom) })
                      }
                    />
                    <Button
                      variant="icon"
                      icon="upload"
                      aria-label="trocar mídia"
                      disabled={importer.busy !== null}
                      onClick={() => void pickVisual()}
                    />
                  </div>
                </motion.div>

                <motion.aside className={styles.side} variants={stagger}>
                  <motion.div variants={rise}>
                    <SoundPanel
                      sound={sound}
                      busy={importer.busy}
                      window={window}
                      bounds={bounds}
                      length={state.length}
                      playing={playing}
                      clock={clock}
                      videoHasAudio={visual.source.hasAudio}
                      onPickFile={() => void pickSound()}
                      onUseVideo={() =>
                        void importer.importSound(visual.blob, visual.name, 'visual')
                      }
                      onRecorded={(recording) =>
                        void importer.importSound(recording.blob, 'gravação', 'mic')
                      }
                      onRemove={() => dispatch({ type: 'sound', sound: null })}
                      onWindow={(next) => dispatch({ type: 'window', window: next })}
                      onLength={(length) => dispatch({ type: 'length', length })}
                      onTogglePlay={() => void togglePlay()}
                      onError={notify}
                    />
                  </motion.div>
                  <motion.div variants={rise}>
                    <ExportPanel
                      format={state.format}
                      formats={formats}
                      capabilities={capabilities}
                      showMatte={showMatte}
                      matte={state.matte}
                      status={exporter.status}
                      progress={exporter.progress}
                      disabled={!exportReady}
                      onFormat={(format) => dispatch({ type: 'format', format })}
                      onMatte={(matte) => dispatch({ type: 'matte', matte })}
                      onExport={generate}
                      onCancel={exporter.cancel}
                    />
                  </motion.div>
                </motion.aside>
              </motion.div>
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
