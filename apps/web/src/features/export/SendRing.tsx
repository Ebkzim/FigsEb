import { AnimatePresence, motion } from 'motion/react'
import { Icon } from '../../ui/Icon'
import { spring } from '../../ui/motion'
import styles from './SendRing.module.css'

const SIZE = 72
const STROKE = 2.5
const RADIUS = (SIZE - STROKE) / 2

interface SendRingProps {
  readonly progress: number
  readonly done: boolean
}

export function SendRing({ progress, done }: SendRingProps) {
  const value = done ? 1 : Math.min(0.99, Math.max(0.02, progress))
  return (
    <span
      className={styles.ring}
      role="progressbar"
      aria-label="progresso do envio"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle
          className={styles.track}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={STROKE}
        />
        <motion.circle
          className={styles.bar}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={STROKE}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: value }}
          transition={{ type: 'spring', stiffness: 90, damping: 20 }}
        />
      </svg>
      <motion.span
        className={styles.core}
        data-done={done || undefined}
        animate={done ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.36 }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.span
              key="done"
              className={styles.icon}
              initial={{ scale: 0.3, rotate: -25, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={spring}
            >
              <Icon name="check" size={24} />
            </motion.span>
          ) : (
            <motion.span
              key="sending"
              className={styles.icon}
              exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.14 } }}
              animate={{ y: [0, -5, 0] }}
              transition={{ repeat: Infinity, duration: 0.9, ease: [0.45, 0, 0.55, 1] }}
            >
              <Icon name="chat" size={22} />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </span>
  )
}
