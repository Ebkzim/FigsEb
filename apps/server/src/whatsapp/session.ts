import makeWASocket, {
  Browsers,
  DisconnectReason,
  generateMessageIDV2,
  jidNormalizedUser,
  prepareWAMessageMedia,
  type WASocket,
} from 'baileys'
import pino from 'pino'
import { RelayError } from '../errors.ts'
import type { StickerMedia } from '../media/convert.ts'
import { memoryAuth } from './memory-auth.ts'
import { installRawEncoder, rawMessage } from './raw.ts'
import { encodeSoundSticker, type UploadedMedia } from './sound-sticker.ts'

export type LinkMethod =
  { readonly kind: 'qr' } | { readonly kind: 'phone'; readonly phone: string }

export interface LinkEvents {
  readonly onQr: (qr: string) => void
  readonly onCode: (code: string) => void
  readonly onLinked: () => void
  readonly onProgress: (ratio: number) => void
}

export const SEND_PROGRESS = {
  linked: 0.05,
  media: 0.2,
  sticker: 0.55,
  audio: 0.75,
  relayed: 0.9,
} as const

const ACK_TICKS = 4

const silent = pino({ level: 'silent' })
const ACK_WAIT_MS = 3000
const PAIRING_DELAY_MS = 1500

installRawEncoder()

function statusOf(error: unknown): number | undefined {
  return (error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
}

function uploaded(
  message:
    | {
        url?: string | null
        directPath?: string | null
        mediaKey?: Uint8Array | null
        fileSha256?: Uint8Array | null
        fileEncSha256?: Uint8Array | null
        fileLength?: number | Long | null
        mediaKeyTimestamp?: number | Long | null
      }
    | null
    | undefined,
): UploadedMedia {
  if (
    !message?.url ||
    !message.directPath ||
    !message.mediaKey ||
    !message.fileSha256 ||
    !message.fileEncSha256
  ) {
    throw new RelayError('send-failed')
  }
  return {
    url: message.url,
    directPath: message.directPath,
    mediaKey: message.mediaKey,
    fileSha256: message.fileSha256,
    fileEncSha256: message.fileEncSha256,
    fileLength: Number(message.fileLength ?? 0),
    mediaKeyTimestamp: Number(message.mediaKeyTimestamp ?? Math.floor(Date.now() / 1000)),
  }
}

type Long = { toNumber(): number }

async function sendToSelf(
  sock: WASocket,
  pending: Promise<StickerMedia>,
  progress: (ratio: number) => void,
): Promise<void> {
  const self = jidNormalizedUser(sock.user?.id)
  if (!self) throw new RelayError('send-failed')
  progress(SEND_PROGRESS.linked)
  const media = await pending
  progress(SEND_PROGRESS.media)
  const upload = sock.waUploadToServer
  const { stickerMessage } = await prepareWAMessageMedia(
    { sticker: media.webp },
    { upload, logger: silent },
  )
  progress(SEND_PROGRESS.sticker)
  const { audioMessage } = await prepareWAMessageMedia(
    { audio: media.ogg, mimetype: 'audio/ogg; codecs=opus' },
    { upload, logger: silent },
  )
  progress(SEND_PROGRESS.audio)
  const bytes = encodeSoundSticker({
    sticker: uploaded(stickerMessage),
    audio: { ...uploaded(audioMessage), seconds: media.seconds },
    emoji: '🔊',
    sentAt: Date.now(),
  })
  await sock.relayMessage(self, rawMessage(bytes, { stickerMessage: {} }), {
    messageId: generateMessageIDV2(sock.user?.id),
  })
  progress(SEND_PROGRESS.relayed)
  for (let tick = 1; tick <= ACK_TICKS; tick++) {
    await new Promise((resolve) => setTimeout(resolve, ACK_WAIT_MS / ACK_TICKS))
    progress(SEND_PROGRESS.relayed + ((0.99 - SEND_PROGRESS.relayed) * tick) / ACK_TICKS)
  }
}

export function deliverToSelf(
  media: Promise<StickerMedia>,
  method: LinkMethod,
  events: LinkEvents,
  signal: AbortSignal,
): Promise<void> {
  const auth = memoryAuth()
  return new Promise<void>((resolve, reject) => {
    let sock: WASocket | null = null
    let settled = false
    let codeRequested = false

    const finish = async (error?: unknown) => {
      if (settled) return
      settled = true
      signal.removeEventListener('abort', onAbort)
      const current = sock
      sock = null
      if (current) {
        if (auth.state.creds.registered || current.user)
          await current.logout().catch(() => undefined)
        current.end(undefined)
      }
      auth.wipe()
      if (error) reject(error)
      else resolve()
    }

    const onAbort = () => void finish(new RelayError('expired'))
    if (signal.aborted) {
      reject(new RelayError('expired'))
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    media.catch((error: unknown) => void finish(error))

    const connect = () => {
      const socket = makeWASocket({
        auth: auth.state,
        logger: silent,
        browser: Browsers.ubuntu('Chrome'),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        getMessage: async () => undefined,
      })
      sock = socket
      socket.ev.on('creds.update', (update) => Object.assign(auth.state.creds, update))
      socket.ev.on('connection.update', async (update) => {
        if (settled || sock !== socket) return
        if (update.qr) {
          if (method.kind === 'qr') events.onQr(update.qr)
          else if (!codeRequested) {
            codeRequested = true
            await new Promise((r) => setTimeout(r, PAIRING_DELAY_MS))
            try {
              events.onCode(await socket.requestPairingCode(method.phone))
            } catch (error) {
              void finish(new RelayError('link-failed', { cause: error }))
            }
          }
        }
        if (update.connection === 'open') {
          events.onLinked()
          try {
            await sendToSelf(socket, media, events.onProgress)
            void finish()
          } catch (error) {
            void finish(
              error instanceof RelayError ? error : new RelayError('send-failed', { cause: error }),
            )
          }
        }
        if (update.connection === 'close') {
          const status = statusOf(update.lastDisconnect?.error)
          if (status === DisconnectReason.restartRequired) {
            connect()
            return
          }
          const code = status === DisconnectReason.timedOut ? 'link-timeout' : 'link-failed'
          void finish(new RelayError(code, { cause: update.lastDisconnect?.error }))
        }
      })
    }

    connect()
  })
}
