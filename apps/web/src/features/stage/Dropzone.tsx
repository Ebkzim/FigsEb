import { AnimatePresence, motion } from 'motion/react'
import { Icon } from '../../ui/Icon'
import { ease } from '../../ui/motion'
import styles from './Dropzone.module.css'

interface DropzoneProps {
  readonly busy: boolean
  readonly soundName: string | null
  readonly onPick: () => void
}

export function Dropzone({ busy, soundName, onPick }: DropzoneProps) {
  return (
    <motion.button
      type="button"
      className={styles.zone}
      data-busy={busy || undefined}
      disabled={busy}
      onClick={onPick}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={ease}
      whileHover={busy ? {} : { scale: 1.01 }}
      whileTap={busy ? {} : { scale: 0.99 }}
    >
      <motion.span
        className={styles.icon}
        animate={busy ? { rotate: 360 } : { rotate: 0 }}
        transition={busy ? { repeat: Infinity, duration: 1.1, ease: 'linear' } : { duration: 0.3 }}
      >
        <Icon name={busy ? 'reset' : 'plus'} size={22} />
      </motion.span>
      <span className={styles.title}>{busy ? 'abrindo' : 'solte uma imagem, gif ou vídeo'}</span>
      <span className={styles.sub}>ou clique para escolher · ctrl v para colar</span>
      <AnimatePresence>
        {soundName && (
          <motion.span
            className={styles.sound}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
          >
            <Icon name="check" size={14} />
            <span className={styles.soundName}>{soundName}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}
