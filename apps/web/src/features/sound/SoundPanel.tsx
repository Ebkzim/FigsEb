import {
  availableModes,
  WINDOW_LENGTHS,
  type AudioMode,
  type Composition,
  type TimeWindow,
  type WindowLength,
} from '@figseb/core'
import { canRecord, type Recording } from '@figseb/media'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import type { Sound } from '../../app/state'
import type { Busy } from '../../hooks/useImporter'
import type { PreviewClock } from '../../lib/clock'
import { Button } from '../../ui/Button'
import { rise } from '../../ui/motion'
import { Segmented } from '../../ui/Segmented'
import { RangeEditor } from '../timeline/RangeEditor'
import { WaveLane } from '../timeline/WaveLane'
import { Recorder } from './Recorder'
import styles from './SoundPanel.module.css'

const MODE_LABELS: Record<AudioMode, string> = {
  original: 'do vídeo',
  replaced: 'outro',
  none: 'sem som',
}

const LENGTHS = WINDOW_LENGTHS.map((value) => ({ value, label: `${value / 1000} s` }))

interface SoundPanelProps {
  readonly composition: Composition
  readonly mode: AudioMode
  readonly visualHasAudio: boolean
  readonly sound: Sound | null
  readonly busy: Busy
  readonly length: WindowLength
  readonly clock: PreviewClock
  readonly onMode: (mode: AudioMode) => void
  readonly onPickFile: () => void
  readonly onRecorded: (recording: Recording) => void
  readonly onRemove: () => void
  readonly onWindow: (window: TimeWindow) => void
  readonly onLength: (length: WindowLength) => void
  readonly onError: (text: string) => void
}

export function SoundPanel(props: SoundPanelProps) {
  const { composition, mode, sound, busy } = props
  const [recording, setRecording] = useState(false)
  const modes = availableModes(composition.visualKind, props.visualHasAudio).map((value) => ({
    value,
    label: MODE_LABELS[value],
  }))
  const selected = modes.some((option) => option.value === mode) ? mode : 'none'
  const isVideo = composition.visualKind === 'video'
  const soundWindow = composition.sound
  const sources = (
    <div className={styles.sources}>
      <Button icon="upload" disabled={busy !== null} onClick={props.onPickFile}>
        {sound ? 'trocar' : 'arquivo'}
      </Button>
      {canRecord() && (
        <Button icon="mic" disabled={busy !== null} onClick={() => setRecording(true)}>
          gravar
        </Button>
      )}
    </div>
  )

  return (
    <section className={styles.panel} aria-label="som">
      <header className={styles.header}>
        <h2 className={styles.title}>som</h2>
      </header>
      <Segmented label="origem do som" value={selected} options={modes} onChange={props.onMode} />

      <AnimatePresence mode="wait" initial={false}>
        {selected === 'replaced' && recording ? (
          <Recorder
            key="recorder"
            onDone={(result) => {
              setRecording(false)
              props.onRecorded(result)
            }}
            onCancel={() => setRecording(false)}
            onError={props.onError}
          />
        ) : selected === 'replaced' && sound && soundWindow && composition.soundBounds ? (
          <motion.div
            key="editor"
            className={styles.editor}
            variants={rise}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            <div className={styles.file}>
              <span className={styles.name} title={sound.name}>
                {sound.name}
              </span>
              <Button
                variant="icon"
                icon="close"
                aria-label="remover som"
                onClick={props.onRemove}
              />
            </div>
            <RangeEditor
              label="trecho do som"
              totalMs={sound.audio.durationMs}
              window={soundWindow}
              bounds={composition.soundBounds}
              resizable={!isVideo}
              onChange={props.onWindow}
              playhead={() => {
                if (!props.clock.sounding) return null
                const at = props.clock.elapsedMs()
                return at <= soundWindow.durationMs ? soundWindow.startMs + at : null
              }}
              lanes={(span) => (
                <WaveLane audio={sound.audio} span={span} window={soundWindow} height={56} />
              )}
            />
            <div className={styles.row}>
              {sources}
              {!isVideo && (
                <div className={styles.length}>
                  <Segmented
                    label="duração máxima"
                    value={props.length}
                    options={LENGTHS}
                    onChange={props.onLength}
                  />
                </div>
              )}
            </div>
          </motion.div>
        ) : selected === 'replaced' ? (
          <motion.div key="empty" variants={rise} initial="hidden" animate="show" exit="exit">
            {sources}
            <p className={styles.hint}>áudio, vídeo ou gravação</p>
          </motion.div>
        ) : selected === 'original' ? (
          <motion.p
            key="original"
            className={styles.hint}
            variants={rise}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            acompanha o trecho do vídeo
          </motion.p>
        ) : (
          <motion.p
            key="none"
            className={styles.hint}
            variants={rise}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            {composition.durationMs > 0 ? 'figurinha animada sem som' : 'figurinha estática'}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {busy === 'sound' && (
          <motion.div
            className={styles.loading}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            aria-label="carregando som"
          />
        )}
      </AnimatePresence>
    </section>
  )
}
