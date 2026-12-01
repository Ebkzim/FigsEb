import { LIMITS } from '@figseb/core'
import { Icon } from '../../ui/Icon'
import styles from './ZoomBar.module.css'

interface ZoomBarProps {
  readonly zoom: number
  readonly onZoom: (zoom: number) => void
}

export function ZoomBar({ zoom, onZoom }: ZoomBarProps) {
  const progress = (zoom - LIMITS.zoomMin) / (LIMITS.zoomMax - LIMITS.zoomMin)
  return (
    <div className={styles.bar}>
      <button
        type="button"
        className={styles.step}
        aria-label="diminuir zoom"
        onClick={() => onZoom(zoom - 0.25)}
      >
        <Icon name="minus" size={14} />
      </button>
      <input
        className={styles.range}
        type="range"
        min={LIMITS.zoomMin}
        max={LIMITS.zoomMax}
        step={0.01}
        value={zoom}
        aria-label="zoom"
        style={{ '--progress': `${progress * 100}%` } as React.CSSProperties}
        onChange={(event) => onZoom(Number(event.target.value))}
      />
      <button
        type="button"
        className={styles.step}
        aria-label="aumentar zoom"
        onClick={() => onZoom(zoom + 0.25)}
      >
        <Icon name="plus" size={14} />
      </button>
      <span className={styles.value}>{zoom.toFixed(1)}×</span>
    </div>
  )
}
