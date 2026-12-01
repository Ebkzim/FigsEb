import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type FormEvent } from 'react'
import { useRelay, type RelayPhase } from '../../hooks/useRelay'
import { relayMessage } from '../../lib/relay'
import { Button } from '../../ui/Button'
import { ease, spring } from '../../ui/motion'
import { Segmented } from '../../ui/Segmented'
import { SendRing } from './SendRing'
import styles from './WhatsAppPanel.module.css'

type Method = 'qr' | 'phone'

const METHODS = [
  { value: 'qr' as const, label: 'qr code' },
  { value: 'phone' as const, label: 'número' },
]

function prefersPhone(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

function formatCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
}

interface WhatsAppPanelProps {
  readonly blob: Blob
  readonly onBack: () => void
}

export function WhatsAppPanel({ blob, onBack }: WhatsAppPanelProps) {
  const relay = useRelay(blob)
  const [method, setMethod] = useState<Method>(prefersPhone() ? 'phone' : 'qr')
  const [phone, setPhone] = useState('')
  const { phase, link, restart } = relay
  const done = phase.phase === 'sent'

  useEffect(() => {
    if (method === 'qr') link({ method: 'qr' })
  }, [method, link])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (phone.replace(/\D/g, '').length >= 10) link({ method: 'phone', phone })
  }

  return (
    <motion.div
      className={styles.panel}
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 16 }}
      transition={ease}
    >
      <header className={styles.header}>
        <Button variant="icon" icon="back" aria-label="voltar" onClick={onBack} />
        <span className={styles.title}>enviar para o seu whatsapp</span>
      </header>

      <AnimatePresence initial={false}>
        {!done && (
          <motion.div exit={{ opacity: 0, height: 0 }} transition={spring}>
            <Segmented
              label="forma de conexão"
              value={method}
              options={METHODS}
              onChange={setMethod}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.stage}>
        <AnimatePresence mode="wait" initial={false}>
          <Body
            key={bodyKey(phase, method)}
            phase={phase}
            method={method}
            phone={phone}
            onPhone={setPhone}
            onSubmit={submit}
            onRetry={restart}
          />
        </AnimatePresence>
      </div>

      <p className={styles.note}>a conexão é desfeita logo após o envio</p>
    </motion.div>
  )
}

function showsPhoneForm(phase: RelayPhase, method: Method): boolean {
  return (
    method === 'phone' &&
    (phase.phase === 'ready' || phase.phase === 'preparing' || phase.phase === 'qr')
  )
}

function bodyKey(phase: RelayPhase, method: Method): string {
  if (showsPhoneForm(phase, method)) return 'phone-form'
  if (phase.phase === 'sending' || phase.phase === 'sent') return 'delivery'
  if (method === 'qr' && phase.phase === 'code') return 'linking'
  return phase.phase
}

interface BodyProps {
  readonly phase: RelayPhase
  readonly method: Method
  readonly phone: string
  readonly onPhone: (value: string) => void
  readonly onSubmit: (event: FormEvent) => void
  readonly onRetry: () => void
}

const fade = {
  initial: { opacity: 0, y: 8, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -6, filter: 'blur(4px)' },
  transition: { duration: 0.24 },
}

function Body({ phase, method, phone, onPhone, onSubmit, onRetry }: BodyProps) {
  if (phase.phase === 'error') {
    return (
      <motion.div className={styles.center} {...fade}>
        <span className={styles.message}>{relayMessage(phase.code)}</span>
        <Button icon="reset" onClick={onRetry}>
          tentar de novo
        </Button>
      </motion.div>
    )
  }
  if (phase.phase === 'sending' || phase.phase === 'sent') {
    const done = phase.phase === 'sent'
    return (
      <motion.div className={styles.center} {...fade}>
        <SendRing progress={done ? 1 : phase.progress} done={done} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={done ? 'done' : 'sending'}
            className={styles.message}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {done ? 'enviada' : 'enviando'}
          </motion.span>
        </AnimatePresence>
        <motion.span
          className={styles.hint}
          initial={false}
          animate={{ opacity: done ? 1 : 0 }}
          transition={{ duration: 0.2, delay: done ? 0.2 : 0 }}
        >
          abra a conversa com você mesmo no whatsapp
        </motion.span>
      </motion.div>
    )
  }
  if (showsPhoneForm(phase, method)) {
    return (
      <motion.form className={styles.form} onSubmit={onSubmit} {...fade}>
        <input
          className={styles.input}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(31) 99999-9999"
          value={phone}
          maxLength={24}
          onChange={(event) => onPhone(event.target.value)}
          aria-label="seu número de whatsapp"
        />
        <Button type="submit" variant="primary" disabled={phone.replace(/\D/g, '').length < 10}>
          gerar código
        </Button>
      </motion.form>
    )
  }
  if (phase.phase === 'qr') {
    return (
      <motion.div className={styles.center} {...fade}>
        <motion.img
          key={phase.svg.length}
          className={styles.qr}
          src={`data:image/svg+xml;utf8,${encodeURIComponent(phase.svg)}`}
          alt="qr code para conectar o whatsapp"
          initial={{ opacity: 0.4, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        />
        <span className={styles.hint}>whatsapp › aparelhos conectados › conectar aparelho</span>
      </motion.div>
    )
  }
  if (phase.phase === 'code' && method === 'phone') {
    const code = formatCode(phase.code)
    return (
      <motion.div className={styles.center} {...fade}>
        <span className={styles.code} aria-label={`código ${code}`}>
          {Array.from(code).map((char, index) => (
            <motion.span
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04, ...spring }}
            >
              {char}
            </motion.span>
          ))}
        </span>
        <span className={styles.hint}>
          whatsapp › aparelhos conectados › conectar com número de telefone
        </span>
      </motion.div>
    )
  }
  return (
    <motion.div className={styles.center} {...fade}>
      <span className={styles.spinner} />
      <span className={styles.hint}>
        {phase.phase === 'preparing' ? 'preparando' : 'conectando'}
      </span>
    </motion.div>
  )
}
