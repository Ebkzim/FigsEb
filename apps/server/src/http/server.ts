import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { Config } from '../config.ts'
import { RelayError } from '../errors.ts'
import type { JobEvent } from '../jobs/job.ts'
import type { JobStore } from '../jobs/store.ts'
import { CLIP_TYPES, clipContainer } from '../media/convert.ts'
import { normalizePhone } from '../phone.ts'
import type { LinkMethod } from '../whatsapp/session.ts'

const JOB_PATH = /^\/jobs\/([A-Za-z0-9_-]{16,64})(\/link|\/events)?$/
const HEARTBEAT_MS = 15_000

function baseHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  })
  res.end(payload)
}

function fail(res: ServerResponse, error: unknown): void {
  const relay = error instanceof RelayError ? error : new RelayError('link-failed')
  if (!res.headersSent) json(res, relay.status, { error: relay.code })
  else res.end()
}

function applyCors(req: IncomingMessage, res: ServerResponse, origins: readonly string[]): boolean {
  const origin = req.headers.origin
  if (!origin) return true
  if (!origins.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Max-Age', '600')
  return true
}

async function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  const declared = Number(req.headers['content-length'] ?? 0)
  if (declared > limit) throw new RelayError('too-large')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > limit) throw new RelayError('too-large')
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for']
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
    if (first) return first
  }
  return req.socket.remoteAddress ?? 'unknown'
}

function parseLink(body: Buffer): LinkMethod {
  let value: unknown
  try {
    value = JSON.parse(body.toString('utf8'))
  } catch {
    throw new RelayError('unsupported')
  }
  const input = value as { method?: unknown; phone?: unknown }
  if (input.method === 'qr') return { kind: 'qr' }
  if (input.method === 'phone' && typeof input.phone === 'string') {
    return { kind: 'phone', phone: normalizePhone(input.phone) }
  }
  throw new RelayError('unsupported')
}

function stream(req: IncomingMessage, res: ServerResponse, store: JobStore, id: string): void {
  const job = store.get(id)
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  const send = (event: JobEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`)
  send(job.last)
  job.on('event', send)
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS)
  const expiry = setTimeout(() => res.end(), Math.max(0, job.expiresAt - Date.now()))
  req.on('close', () => {
    clearInterval(heartbeat)
    clearTimeout(expiry)
    job.off('event', send)
  })
}

export function createRelayServer(config: Config, store: JobStore): Server {
  return createServer(async (req, res) => {
    baseHeaders(res)
    try {
      if (!applyCors(req, res, config.origins)) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const url = new URL(req.url ?? '/', 'http://relay.local')
      if (req.method === 'OPTIONS') {
        res.writeHead(204).end()
        return
      }
      if (req.method === 'GET' && url.pathname === '/health') {
        json(res, 200, { ok: true })
        return
      }
      if (req.method === 'POST' && url.pathname === '/jobs') {
        const type = (req.headers['content-type'] ?? '').split(';')[0]?.trim()
        if (!Object.values(CLIP_TYPES).includes(type ?? '')) throw new RelayError('unsupported')
        const body = await readBody(req, config.maxUploadBytes)
        const container = clipContainer(body)
        if (!container || CLIP_TYPES[container] !== type) throw new RelayError('unsupported')
        const job = store.create(clientIp(req, config.trustProxy), body)
        json(res, 201, { id: job.id, expiresAt: job.expiresAt })
        return
      }
      const match = JOB_PATH.exec(url.pathname)
      if (!match?.[1]) throw new RelayError('not-found')
      const id = match[1]
      const action = match[2]
      if (req.method === 'GET' && action === '/events') {
        stream(req, res, store, id)
        return
      }
      if (req.method === 'POST' && action === '/link') {
        const job = store.get(id)
        const method = parseLink(await readBody(req, 1024))
        if (!store.canLink(job)) throw new RelayError('busy')
        void job.link(method)
        json(res, 202, { ok: true })
        return
      }
      if (req.method === 'DELETE' && !action) {
        store.remove(id)
        res.writeHead(204).end()
        return
      }
      throw new RelayError('not-found')
    } catch (error) {
      fail(res, error)
    }
  })
}
