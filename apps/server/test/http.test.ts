import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { loadConfig } from '../src/config.ts'
import { createRelayServer } from '../src/http/server.ts'
import { JobStore } from '../src/jobs/store.ts'

const ORIGIN = 'http://localhost:5173'
const MP4 = Buffer.concat([Buffer.from('\0\0\0\x18ftypisom'), Buffer.alloc(64)])

let base = ''
let store: JobStore
const server = (() => {
  const config = { ...loadConfig({ FIGSEB_ORIGINS: ORIGIN }), maxUploadBytes: 1024 }
  store = new JobStore(
    { ttlMs: 60_000, maxJobs: 10, maxSessions: 2, rateWindowMs: 60_000, rateMax: 100 },
    {
      convert: vi.fn(async () => ({ webp: Buffer.from('w'), ogg: Buffer.from('o'), seconds: 1 })),
      deliver: vi.fn(async (_m, _method, events) => {
        events.onQr('qr-data')
        await new Promise((r) => setTimeout(r, 30))
        events.onLinked()
      }),
      renderQr: vi.fn(async (qr: string) => `<svg data-qr="${qr}"/>`),
    },
  )
  return createRelayServer(config, store)
})()

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  store.dispose()
  server.close()
})

const post = (path: string, body: string | Buffer, type: string, origin = ORIGIN) =>
  fetch(base + path, { method: 'POST', body, headers: { 'Content-Type': type, Origin: origin } })

async function readEvents(id: string, until: string): Promise<string[]> {
  const res = await fetch(`${base}/jobs/${id}/events`, { headers: { Origin: ORIGIN } })
  if (!res.body) throw new Error('no body')
  const reader = res.body.getReader()
  const states: string[] = []
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += new TextDecoder().decode(value)
    for (const line of buffer.split('\n\n').slice(0, -1)) {
      if (line.startsWith('data: '))
        states.push((JSON.parse(line.slice(6)) as { state: string }).state)
    }
    buffer = buffer.split('\n\n').pop() ?? ''
    if (states.includes(until)) break
  }
  await reader.cancel()
  return states
}

describe('relay http', () => {
  it('rejects foreign origins', async () => {
    const res = await post('/jobs', MP4, 'video/mp4', 'https://evil.example')
    expect(res.status).toBe(403)
  })

  it('answers preflight for allowed origins', async () => {
    const res = await fetch(`${base}/jobs`, { method: 'OPTIONS', headers: { Origin: ORIGIN } })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
  })

  it('validates uploads', async () => {
    expect((await post('/jobs', MP4, 'image/png')).status).toBe(415)
    expect((await post('/jobs', MP4, 'video/webm')).status).toBe(415)
    const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32)])
    expect((await post('/jobs', webm, 'video/webm')).status).toBe(201)
    expect((await post('/jobs', Buffer.from('nope'), 'video/mp4')).status).toBe(415)
    expect((await post('/jobs', Buffer.alloc(4096), 'video/mp4')).status).toBe(413)
  })

  it('runs a job end to end over sse', async () => {
    const created = await post('/jobs', MP4, 'video/mp4')
    expect(created.status).toBe(201)
    const { id } = (await created.json()) as { id: string }
    const events = readEvents(id, 'sent')
    await new Promise((r) => setTimeout(r, 20))
    const linked = await post(
      `/jobs/${id}/link`,
      JSON.stringify({ method: 'qr' }),
      'application/json',
    )
    expect(linked.status).toBe(202)
    expect(await events).toEqual(expect.arrayContaining(['qr', 'sending', 'sent']))
  })

  it('validates link bodies', async () => {
    const { id } = (await (await post('/jobs', MP4, 'video/mp4')).json()) as { id: string }
    const bad = await post(
      `/jobs/${id}/link`,
      JSON.stringify({ method: 'phone', phone: '12' }),
      'application/json',
    )
    expect(bad.status).toBe(400)
    expect(await bad.json()).toEqual({ error: 'invalid-phone' })
  })

  it('returns 404 for unknown jobs and deletes known ones', async () => {
    expect((await fetch(`${base}/jobs/${'x'.repeat(22)}/events`)).status).toBe(404)
    const { id } = (await (await post('/jobs', MP4, 'video/mp4')).json()) as { id: string }
    expect(
      (await fetch(`${base}/jobs/${id}`, { method: 'DELETE', headers: { Origin: ORIGIN } })).status,
    ).toBe(204)
    expect((await fetch(`${base}/jobs/${id}/events`)).status).toBe(404)
  })
})
