import { motion, type HTMLMotionProps } from 'motion/react'
import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { press } from './motion'
import styles from './Button.module.css'

type Variant = 'primary' | 'quiet' | 'icon'

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  readonly variant?: Variant
  readonly icon?: IconName
  readonly children?: ReactNode
}

export function Button({
  variant = 'quiet',
  icon,
  children,
  className,
  type = 'button',
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      className={[styles.button, styles[variant], className].filter(Boolean).join(' ')}
      {...(disabled ? {} : press)}
      {...rest}
    >
      {icon && <Icon name={icon} size={variant === 'icon' ? 18 : 16} />}
      {children && <span className={styles.label}>{children}</span>}
    </motion.button>
  )
}
