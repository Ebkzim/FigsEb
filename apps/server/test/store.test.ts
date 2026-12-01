import { describe, expect, it, vi } from 'vitest'
import type { JobDeps } from '../src/jobs/job.ts'
import { JobStore } from '../src/jobs/store.ts'

const deps = (): JobDeps => ({
  convert: vi.fn(async () => ({ webp: Buffer.from('w'), ogg: Buffer.from('o'), seconds: 1 })),
  deliver: vi.fn(async (media, _method, events) => {
    await media
    events.onLinked()
  }),
  renderQr: vi.fn(async () => '<svg/>'),
})

const limits = { ttlMs: 1000, maxJobs: 3, maxSessions: 1, rateWindowMs: 10_000, rateMax: 2 }

describe('JobStore', () => {
  it('rate limits per ip', () => {
    const store = new JobStore(limits, deps())
    store.create('a', Buffer.from('x'))
    store.create('a', Buffer.from('x'))
    expect(() => store.create('a', Buffer.from('x'))).toThrow('rate-limited')
    expect(() => store.create('b', Buffer.from('x'))).not.toThrow()
    store.dispose()
  })

  it('caps total jobs', () => {
    const store = new JobStore({ ...limits, rateMax: 99 }, deps())
    for (let i = 0; i < 3; i++) store.create(`ip${i}`, Buffer.from('x'))
    expect(() => store.create('z', Buffer.from('x'))).toThrow('busy')
    store.dispose()
  })

  it('expires jobs after ttl', () => {
    let now = 0
    const store = new JobStore(limits, deps(), () => now)
    const job = store.create('a', Buffer.from('x'))
    now = 2000
    expect(() => store.get(job.id)).toThrow('expired')
    expect(() => store.get(job.id)).toThrow('not-found')
    store.dispose()
  })

  it('walks a job through to sent', async () => {
    const store = new JobStore(limits, deps())
    const job = store.create('a', Buffer.from('x'))
    const states: string[] = []
    job.on('event', (e) => states.push(e.state))
    await new Promise((r) => setTimeout(r, 0))
    await job.link({ kind: 'qr' })
    expect(states).toEqual(['ready', 'linking', 'sending', 'sent'])
    store.dispose()
  })

  it('stays linking when conversion finishes later', async () => {
    const store = new JobStore(limits, deps())
    const job = store.create('a', Buffer.from('x'))
    const states: string[] = []
    job.on('event', (e) => states.push(e.state))
    await job.link({ kind: 'qr' })
    expect(states).toEqual(['linking', 'sending', 'sent'])
    store.dispose()
  })

  it('streams clamped send progress', async () => {
    const progressing = {
      ...deps(),
      deliver: vi.fn(async (_media, _method, events) => {
        events.onLinked()
        events.onProgress(0.5)
        events.onProgress(2)
      }),
    }
    const store = new JobStore(limits, progressing)
    const job = store.create('a', Buffer.from('x'))
    const progress: number[] = []
    job.on('event', (e) => {
      if (e.state === 'sending') progress.push(e.progress)
    })
    await job.link({ kind: 'qr' })
    expect(progress).toEqual([0, 0.5, 1])
    expect(job.last).toEqual({ state: 'sent' })
    store.dispose()
  })

  it('reports conversion failures', async () => {
    const failing = { ...deps(), convert: vi.fn(async () => Promise.reject(new Error('x'))) }
    const store = new JobStore(limits, failing)
    const job = store.create('a', Buffer.from('x'))
    await new Promise((r) => setTimeout(r, 0))
    expect(job.last).toEqual({ state: 'error', code: 'convert-failed' })
    store.dispose()
  })
})
