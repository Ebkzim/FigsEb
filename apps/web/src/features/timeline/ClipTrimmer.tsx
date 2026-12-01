import { WINDOW_LENGTHS, type Composition, type TimeWindow, type WindowLength } from '@figseb/core'
import type { PcmAudio } from '@figseb/media'
import { motion } from 'motion/react'
import type { Visual } from '../../app/state'
import type { PreviewClock } from '../../lib/clock'
import { rise } from '../../ui/motion'
import { Segmented } from '../../ui/Segmented'
import { FilmLane } from './FilmLane'
import { RangeEditor } from './RangeEditor'
import { WaveLane } from './WaveLane'
import styles from './Section.module.css'

const LENGTHS = WINDOW_LENGTHS.map((value) => ({ value, label: `${value / 1000} s` }))

interface ClipTrimmerProps {
  readonly visual: Visual
  readonly visualAudio: PcmAudio | null
  readonly composition: Composition
  readonly length: WindowLength
  readonly clock: PreviewClock
  readonly onClip: (clip: TimeWindow) => void
  readonly onLength: (length: WindowLength) => void
}

export function ClipTrimmer(props: ClipTrimmerProps) {
  const { composition, clock } = props
  const clip = composition.clip
  if (!clip || !composition.clipBounds || !composition.visualDurationMs) return null
  return (
    <motion.section className={styles.section} variants={rise} aria-label="trecho do vídeo">
      <header className={styles.header}>
        <h2 className={styles.title}>trecho</h2>
        <div className={styles.compact}>
          <Segmented
            label="duração máxima"
            value={props.length}
            options={LENGTHS}
            onChange={props.onLength}
          />
        </div>
      </header>
      <RangeEditor
        label="trecho do vídeo"
        totalMs={composition.visualDurationMs}
        window={clip}
        bounds={composition.clipBounds}
        resizable
        onChange={props.onClip}
        playhead={() => clip.startMs + clock.elapsedMs()}
        lanes={(span) => (
          <>
            <FilmLane source={props.visual.source} span={span} height={48} />
            {props.visualAudio && (
              <WaveLane audio={props.visualAudio} span={span} window={clip} height={26} />
            )}
          </>
        )}
      />
    </motion.section>
  )
}
