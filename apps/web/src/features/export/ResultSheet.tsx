import { baseName, formatBytes, formatSeconds } from '@figseb/core'
import type { ExportResult } from '@figseb/media'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import { canShareFile, download } from '../../lib/files'
import { relayEnabled } from '../../lib/relay'
import { Button } from '../../ui/Button'
import { soft } from '../../ui/motion'
import styles from './ResultSheet.module.css'
import { WhatsAppPanel } from './WhatsAppPanel'

interface ResultSheetProps {
  readonly result: ExportResult
  readonly sourceName: string
  readonly onClose: () => void
}

export function ResultSheet({ result, sourceName, onClose }: ResultSheetProps) {
  const url = useObjectUrl(result.blob)
  const [view, setView] = useState<'result' | 'whatsapp'>('result')
  const canSendToWhatsApp = relayEnabled && result.format !== 'webp' && result.hasAudio
  const fileName = `${baseName(sourceName)}.${result.extension}`
  const file = useMemo(
    () => new File([result.blob], fileName, { type: result.mimeType }),
    [fileName, result],
  )
  const shareable = canShareFile(file)
  const meta = [
    result.format,
    `${result.side} px`,
    formatBytes(result.blob.size),
    result.durationMs ? formatSeconds(result.durationMs) : null,
  ].filter(Boolean)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (view === 'whatsapp') setView('result')
      else onClose()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose, view])

  const share = async () => {
    try {
      await navigator.share({ files: [file] })
    } catch {
      return
    }
  }

  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="figurinha pronta"
        initial={{ opacity: 0, y: 32, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={soft}
        layout
        onClick={(event) => event.stopPropagation()}
      >
        <AnimatePresence mode="wait" initial={false}>
          {view === 'whatsapp' ? (
            <WhatsAppPanel key="whatsapp" blob={result.blob} onBack={() => setView('result')} />
          ) : (
            <motion.div
              key="result"
              className={styles.body}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.24 }}
            >
              <motion.div
                className={styles.preview}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ ...soft, delay: 0.08 }}
              >
                {url &&
                  (result.format === 'webp' ? (
                    <img src={url} alt="figurinha" className={styles.media} />
                  ) : (
                    <video src={url} className={styles.media} autoPlay loop playsInline controls />
                  ))}
              </motion.div>
              <motion.p
                className={styles.meta}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.16 }}
              >
                {meta.join(' · ')}
              </motion.p>
              <div className={styles.actions}>
                <Button variant="icon" icon="back" aria-label="voltar" onClick={onClose} />
                {shareable && (
                  <Button icon="share" onClick={() => void share()}>
                    compartilhar
                  </Button>
                )}
                <Button
                  variant="primary"
                  icon="download"
                  className={styles.grow}
                  onClick={() => download(result.blob, fileName)}
                >
                  baixar
                </Button>
              </div>
              {canSendToWhatsApp && (
                <Button icon="chat" className={styles.whatsapp} onClick={() => setView('whatsapp')}>
                  enviar para o whatsapp
                </Button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  )
}
