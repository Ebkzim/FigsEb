import {
  zoomCrop,
  type Composition,
  type Crop,
  type ExportFormat,
  type TimeWindow,
  type WindowLength,
} from '@figseb/core'
import type { Capabilities, Recording } from '@figseb/media'
import { motion } from 'motion/react'
import { useCallback, type Dispatch } from 'react'
import { ExportPanel } from '../features/export/ExportPanel'
import { Transport } from '../features/preview/Transport'
import { WhatsAppPreview } from '../features/preview/WhatsAppPreview'
import { SoundPanel } from '../features/sound/SoundPanel'
import { Stage } from '../features/stage/Stage'
import { useFrameSource } from '../features/stage/useFrameSource'
import { ZoomBar } from '../features/stage/ZoomBar'
import { ClipTrimmer } from '../features/timeline/ClipTrimmer'
import type { Exporter } from '../hooks/useExporter'
import type { Busy } from '../hooks/useImporter'
import type { LazyClip } from '../lib/clip'
import type { PreviewClock } from '../lib/clock'
import { Button } from '../ui/Button'
import { rise, stagger } from '../ui/motion'
import type { ProjectAction, ProjectState, Visual } from './state'
import styles from './App.module.css'

interface EditorProps {
  readonly state: ProjectState
  readonly visual: Visual
  readonly composition: Composition
  readonly clip: LazyClip | null
  readonly clock: PreviewClock
  readonly capabilities: Capabilities
  readonly formats: readonly ExportFormat[]
  readonly busy: Busy
  readonly exporter: Exporter
  readonly exportReady: boolean
  readonly dispatch: Dispatch<ProjectAction>
  readonly onPickVisual: () => void
  readonly onPickSound: () => void
  readonly onRecorded: (recording: Recording) => void
  readonly onGenerate: () => void
  readonly onError: (text: string) => void
}

export function Editor(props: EditorProps) {
  const { state, visual, composition, clip, clock, exporter, dispatch } = props
  const exporting = exporter.status === 'running'
  const frames = useFrameSource(visual, composition, clock, exporting)
  const onCrop = useCallback((crop: Crop) => dispatch({ type: 'crop', crop }), [dispatch])
  const onClip = useCallback((clip: TimeWindow) => dispatch({ type: 'clip', clip }), [dispatch])
  const onLength = useCallback(
    (length: WindowLength) => dispatch({ type: 'length', length }),
    [dispatch],
  )
  const onWindow = useCallback(
    (window: TimeWindow) => dispatch({ type: 'sound-window', window }),
    [dispatch],
  )
  const alpha = visual.source.hasAlpha
  const stageMatte = state.format === 'mp4' && alpha ? state.matte : null
  const visualHasAudio =
    state.visualAudio !== null || (visual.source.hasAudio && props.busy === 'sound')

  return (
    <motion.div
      className={styles.editor}
      data-trim={composition.clipBounds ? '' : undefined}
      variants={stagger}
      initial="hidden"
      animate="show"
      exit={{ opacity: 0 }}
    >
      <motion.div className={styles.stage} variants={stagger}>
        <motion.div className={styles.stack} variants={rise}>
          <Stage
            frames={frames}
            crop={state.crop}
            matte={stageMatte}
            paused={exporting}
            onCrop={onCrop}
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
              disabled={props.busy !== null}
              onClick={props.onPickVisual}
            />
          </div>
          <Transport clock={clock} durationMs={composition.durationMs} clip={clip} />
        </motion.div>
        <ClipTrimmer
          visual={visual}
          visualAudio={state.visualAudio}
          composition={composition}
          length={state.length}
          clock={clock}
          onClip={onClip}
          onLength={onLength}
        />
      </motion.div>

      <motion.aside className={styles.side} variants={stagger}>
        <WhatsAppPreview
          frames={frames}
          crop={state.crop}
          matte={stageMatte}
          clock={clock}
          clip={clip}
          paused={exporting}
        />
        <motion.div variants={rise}>
          <SoundPanel
            composition={composition}
            mode={state.mode}
            visualHasAudio={visualHasAudio}
            sound={state.sound}
            busy={props.busy}
            length={state.length}
            clock={clock}
            onMode={(mode) => dispatch({ type: 'mode', mode })}
            onPickFile={props.onPickSound}
            onRecorded={props.onRecorded}
            onRemove={() => dispatch({ type: 'sound', sound: null })}
            onWindow={onWindow}
            onLength={onLength}
            onError={props.onError}
          />
        </motion.div>
        <motion.div variants={rise}>
          <ExportPanel
            format={state.format}
            formats={props.formats}
            capabilities={props.capabilities}
            showMatte={state.format === 'mp4' && alpha}
            matte={state.matte}
            status={exporter.status}
            progress={exporter.progress}
            disabled={!props.exportReady}
            onFormat={(format) => dispatch({ type: 'format', format })}
            onMatte={(matte) => dispatch({ type: 'matte', matte })}
            onExport={props.onGenerate}
            onCancel={exporter.cancel}
          />
        </motion.div>
      </motion.aside>
    </motion.div>
  )
}
