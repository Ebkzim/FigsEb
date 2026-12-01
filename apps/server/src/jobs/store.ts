import { RelayError } from '../errors.ts'
import { Job, type JobDeps } from './job.ts'

export interface StoreLimits {
  readonly ttlMs: number
  readonly maxJobs: number
  readonly maxSessions: number
  readonly rateWindowMs: number
  readonly rateMax: number
}

export class JobStore {
  readonly #jobs = new Map<string, Job>()
  readonly #hits = new Map<string, number[]>()
  readonly #limits: StoreLimits
  readonly #deps: JobDeps
  readonly #now: () => number
  readonly #sweeper: ReturnType<typeof setInterval>

  constructor(limits: StoreLimits, deps: JobDeps, now: () => number = Date.now) {
    this.#limits = limits
    this.#deps = deps
    this.#now = now
    this.#sweeper = setInterval(() => this.sweep(), 15_000)
    this.#sweeper.unref()
  }

  get size(): number {
    return this.#jobs.size
  }

  #allow(ip: string): boolean {
    const now = this.#now()
    const recent = (this.#hits.get(ip) ?? []).filter((t) => now - t < this.#limits.rateWindowMs)
    if (recent.length >= this.#limits.rateMax) {
      this.#hits.set(ip, recent)
      return false
    }
    recent.push(now)
    this.#hits.set(ip, recent)
    return true
  }

  create(ip: string, mp4: Uint8Array): Job {
    this.sweep()
    if (this.#jobs.size >= this.#limits.maxJobs) throw new RelayError('busy')
    if (!this.#allow(ip)) throw new RelayError('rate-limited')
    const job = new Job(ip, mp4, this.#now() + this.#limits.ttlMs, this.#deps)
    this.#jobs.set(job.id, job)
    return job
  }

  get(id: string): Job {
    const job = this.#jobs.get(id)
    if (!job || job.closed) throw new RelayError('not-found')
    if (job.expiresAt <= this.#now()) {
      this.remove(id, 'expired')
      throw new RelayError('expired')
    }
    return job
  }

  canLink(job: Job): boolean {
    if (job.linking) return true
    let active = 0
    for (const other of this.#jobs.values()) if (other.linking) active += 1
    return active < this.#limits.maxSessions
  }

  remove(id: string, reason: 'expired' | null = null): void {
    const job = this.#jobs.get(id)
    if (!job) return
    this.#jobs.delete(id)
    job.close(reason)
  }

  sweep(): void {
    const now = this.#now()
    for (const [id, job] of this.#jobs)
      if (job.expiresAt <= now || job.closed) this.remove(id, 'expired')
    for (const [ip, hits] of this.#hits) {
      const recent = hits.filter((t) => now - t < this.#limits.rateWindowMs)
      if (recent.length === 0) this.#hits.delete(ip)
      else this.#hits.set(ip, recent)
    }
  }

  dispose(): void {
    clearInterval(this.#sweeper)
    for (const id of [...this.#jobs.keys()]) this.remove(id, 'expired')
  }
}
