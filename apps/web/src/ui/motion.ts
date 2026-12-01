import type { Transition, Variants } from 'motion/react'

export const spring: Transition = { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }
export const soft: Transition = { type: 'spring', stiffness: 260, damping: 30 }
export const ease: Transition = { duration: 0.32, ease: [0.22, 1, 0.36, 1] }

export const press = {
  whileHover: { y: -1 },
  whileTap: { scale: 0.96, y: 0 },
  transition: spring,
} as const

export const rise: Variants = {
  hidden: { opacity: 0, y: 14, filter: 'blur(4px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: ease },
  exit: { opacity: 0, y: -8, filter: 'blur(4px)', transition: { duration: 0.18 } },
}

export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
}
