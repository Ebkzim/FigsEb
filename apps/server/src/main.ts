import QRCode from 'qrcode'
import { loadConfig } from './config.ts'
import { createRelayServer } from './http/server.ts'
import { JobStore } from './jobs/store.ts'
import { convertClip } from './media/convert.ts'
import { deliverToSelf } from './whatsapp/session.ts'

const config = loadConfig()

const store = new JobStore(
  {
    ttlMs: config.jobTtlMs,
    maxJobs: config.maxJobs,
    maxSessions: config.maxSessions,
    rateWindowMs: config.rateWindowMs,
    rateMax: config.rateMax,
  },
  {
    convert: (mp4) => convertClip(mp4, config.ffmpeg),
    deliver: deliverToSelf,
    renderQr: (qr) =>
      QRCode.toString(qr, { type: 'svg', margin: 1, color: { dark: '#0a0a0a', light: '#ffffff' } }),
  },
)

const server = createRelayServer(config, store)
server.requestTimeout = 120_000
server.headersTimeout = 30_000

server.listen(config.port, config.host, () => {
  process.stdout.write(`figseb relay on http://${config.host}:${config.port}\n`)
})

const shutdown = () => {
  store.dispose()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
