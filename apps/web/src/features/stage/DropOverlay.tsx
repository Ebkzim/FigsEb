import { AnimatePresence, motion } from 'motion/react'
import { Icon } from '../../ui/Icon'
import { spring } from '../../ui/motion'
import styles from './DropOverlay.module.css'

export function DropOverlay({ visible }: { readonly visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-hidden="true"
        >
          <motion.div
            className={styles.card}
            initial={{ scale: 0.9, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95 }}
            transition={spring}
          >
            <motion.span
              animate={{ y: [0, -4, 0] }}
              transition={{ repeat: Infinity, duration: 1.4 }}
            >
              <Icon name="download" size={22} />
            </motion.span>
            solte para adicionar
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
