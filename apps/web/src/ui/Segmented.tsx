import { motion } from 'motion/react'
import { useId } from 'react'
import { spring } from './motion'
import styles from './Segmented.module.css'

export interface SegmentedOption<T extends string | number> {
  readonly value: T
  readonly label: string
  readonly disabled?: boolean
  readonly hint?: string
}

interface SegmentedProps<T extends string | number> {
  readonly label: string
  readonly value: T
  readonly options: readonly SegmentedOption<T>[]
  readonly onChange: (value: T) => void
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<T>) {
  const id = useId()
  return (
    <div className={styles.group} role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            title={option.disabled ? option.hint : undefined}
            className={styles.option}
            data-active={active || undefined}
            onClick={() => onChange(option.value)}
          >
            {active && (
              <motion.span layoutId={`${id}-thumb`} className={styles.thumb} transition={spring} />
            )}
            <span className={styles.text}>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
