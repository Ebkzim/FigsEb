import type { ExportFormat } from '@figseb/core'
import type { Capabilities } from '@figseb/media'
import { AnimatePresence, motion } from 'motion/react'
import { MATTES } from '../../app/state'
import type { ExportStatus } from '../../hooks/useExporter'
import { Button } from '../../ui/Button'
import { spring } from '../../ui/motion'
import { Segmented } from '../../ui/Segmented'
import styles from './ExportPanel.module.css'

const HINTS: Record<ExportFormat, string> = {
  mp4: 'vídeo com som',
  webm: 'vídeo com som e transparência',
  webp: 'figurinha sem som',
}

const MATTE_NAMES: Record<string, string> = {
  '#ffffff': 'branco',
  '#0a0a0a': 'preto',
  '#8a8a8a': 'cinza',
}

interface ExportPanelProps {
  readonly format: ExportFormat
  readonly formats: readonly ExportFormat[]
  readonly capabilities: Capabilities
  readonly showMatte: boolean
  readonly matte: string
  readonly status: ExportStatus
  readonly progress: number
  readonly disabled: boolean
  readonly onFormat: (format: ExportFormat) => void
  readonly onMatte: (matte: string) => void
  readonly onExport: () => void
  readonly onCancel: () => void
}

export function ExportPanel(props: ExportPanelProps) {
  const running = props.status === 'running'
  const options = (['mp4', 'webm', 'webp'] as const).map((value) => {
    const unsupported = !props.capabilities[value]
    const needsSound = !props.formats.includes(value)
    return {
      value,
      label: value,
      disabled: needsSound || unsupported || running,
      ...(unsupported
        ? { hint: 'seu navegador não gera esse formato' }
        : needsSound
          ? { hint: 'adicione um som para gerar vídeo' }
          : {}),
    }
  })

  return (
    <section className={styles.panel} aria-label="exportar">
      <header className={styles.header}>
        <h2 className={styles.title}>formato</h2>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={props.format}
            className={styles.hint}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {HINTS[props.format]}
          </motion.span>
        </AnimatePresence>
      </header>

      <Segmented label="formato" value={props.format} options={options} onChange={props.onFormat} />

      <AnimatePresence initial={false}>
        {props.showMatte && (
          <motion.div
            className={styles.matte}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
          >
            <span className={styles.label}>fundo</span>
            <div className={styles.swatches} role="radiogroup" aria-label="fundo">
              {MATTES.map((color) => (
                <motion.button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={props.matte === color}
                  aria-label={MATTE_NAMES[color]}
                  className={styles.swatch}
                  data-active={props.matte === color || undefined}
                  style={{ background: color }}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  transition={spring}
                  onClick={() => props.onMatte(color)}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.action}>
        <Button
          variant="primary"
          className={styles.generate}
          disabled={props.disabled || running}
          onClick={props.onExport}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={running ? 'running' : 'idle'}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}
            >
              {running ? `gerando ${Math.round(props.progress * 100)}%` : 'gerar figurinha'}
            </motion.span>
          </AnimatePresence>
          <motion.span
            className={styles.fill}
            initial={false}
            animate={{ scaleX: running ? props.progress : 0, opacity: running ? 1 : 0 }}
            transition={{ type: 'spring', stiffness: 120, damping: 24 }}
          />
        </Button>
        <AnimatePresence>
          {running && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={spring}
            >
              <Button variant="icon" icon="close" aria-label="cancelar" onClick={props.onCancel} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
