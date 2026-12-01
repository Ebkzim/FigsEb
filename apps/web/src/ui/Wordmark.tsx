import { motion } from 'motion/react'
import styles from './Wordmark.module.css'

const LETTERS = Array.from('FigsEb')

export function Wordmark() {
  return (
    <span className={styles.mark} aria-label="FigsEb">
      {LETTERS.map((letter, index) => (
        <motion.span
          key={index}
          aria-hidden="true"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 * index, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          {letter}
        </motion.span>
      ))}
    </span>
  )
}
