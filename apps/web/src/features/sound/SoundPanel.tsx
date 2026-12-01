import { WINDOW_LENGTHS, type TimeWindow, type WindowBounds, type WindowLength } from '@figseb/core'
import type { Recording } from '@figseb/media'
import { canRecord } from '@figseb/media'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import type { Sound } from '../../app/state'
import type { Busy } from '../../hooks/useImporter'
import type { PreviewClock } from '../../lib/clock'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { rise } from '../../ui/motion'
import { Segmented } from '../../ui/Segmented'
import { Recorder } from './Recorder'
import { Waveform } from './Waveform'
import styles from './SoundPanel.module.css'

interface SoundPanelProps {
  readonly sound: Sound | null
  readonly busy: Busy
  readonly window: TimeWindow
  readonly bounds: WindowBounds
  readonly length: WindowLength
  readonly playing: boolean
  readonly clock: PreviewClock
  readonly videoHasAudio: boolean
  readonly onPickFile: () => void
  readonly onUseVideo: () => void
  readonly onRecorded: (recording: Recording) => void
  readonly onRemove: () => void
  readonly onWindow: (window: TimeWindow) => void
  readonly onLength: (length: WindowLength) => void
  readonly onTogglePlay: () => void
  readonly onError: (text: string) => void
}

const LENGTH_OPTIONS = WINDOW_LENGTHS.map((value) => ({ value, label: `${value / 1000} s` }))

export function SoundPanel(props: SoundPanelProps) {
  const { sound, busy, playing } = props
  const [recording, setRecording] = useState(false)

  return (
    <section className={styles.panel} aria-label="som">
      <header className={styles.header}>
        <h2 className={styles.title}>som</h2>
        <AnimatePresence>
          {sound && (
            <motion.span
              className={styles.name}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              title={sound.name}
            >
              {sound.name}
            </motion.span>
          )}
        </AnimatePresence>
        {sound && (
          <Button variant="icon" icon="close" aria-label="remover som" onClick={props.onRemove} />
        )}
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {recording ? (
          <Recorder
            key="recorder"
            onDone={(result) => {
              setRecording(false)
              props.onRecorded(result)
            }}
            onCancel={() => setRecording(false)}
            onError={props.onError}
          />
        ) : sound ? (
          <motion.div
            key="editor"
            className={styles.editor}
            variants={rise}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            <Waveform
              audio={sound.audio}
              window={props.window}
              bounds={props.bounds}
              clock={props.clock}
              onChange={props.onWindow}
            />
            <div className={styles.controls}>
              <motion.button
                type="button"
                className={styles.play}
                aria-label={playing ? 'pausar' : 'ouvir'}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                onClick={props.onTogglePlay}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={playing ? 'pause' : 'play'}
                    initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6, rotate: 30 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Icon name={playing ? 'pause' : 'play'} size={16} />
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <div className={styles.length}>
                <Segmented
                  label="duração máxima"
                  value={props.length}
                  options={LENGTH_OPTIONS}
                  onChange={props.onLength}
                />
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            className={styles.sources}
            variants={rise}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            <Button icon="upload" disabled={busy !== null} onClick={props.onPickFile}>
              arquivo
            </Button>
            {canRecord() && (
              <Button icon="mic" disabled={busy !== null} onClick={() => setRecording(true)}>
                gravar
              </Button>
            )}
            {props.videoHasAudio && (
              <Button icon="film" disabled={busy !== null} onClick={props.onUseVideo}>
                do vídeo
              </Button>
            )}
          </motion.div>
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
