import type { PcmAudio } from '@figseb/media'
import { PreviewPlayer } from './player'

export interface ClockMaster {
  elapsedMs(): number
  seek(ms: number): void
}

const DRIFT_LIMIT_MS = 120

export class PreviewClock {
  readonly player = new PreviewPlayer()
  #origin = performance.now()
  #durationMs = 0
  #master: ClockMaster | null = null
  #clip: PcmAudio | null = null
  #listeners = new Set<() => void>()

  get durationMs(): number {
    return this.#durationMs
  }

  get sounding(): boolean {
    return this.player.playing
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #notify(): void {
    for (const listener of this.#listeners) listener()
  }

  #clamp(ms: number): number {
    return this.#durationMs > 0 ? Math.min(Math.max(0, ms), this.#durationMs) : 0
  }

  setMaster(master: ClockMaster | null): void {
    if (this.#master === master) return
    const at = this.elapsedMs()
    this.#master = master
    this.#origin = performance.now() - at
  }

  setDuration(durationMs: number): void {
    if (durationMs === this.#durationMs) return
    this.#durationMs = durationMs
    if (!this.#master) this.#origin = performance.now()
    if (durationMs <= 0) this.player.stop()
    this.#notify()
  }

  elapsedMs(now: number = performance.now()): number {
    if (this.#master) return this.#clamp(this.#master.elapsedMs())
    if (this.player.playing) return this.player.elapsedMs()
    const elapsed = Math.max(0, now - this.#origin)
    return this.#durationMs > 0 ? elapsed % this.#durationMs : 0
  }

  driftMs(): number {
    if (!this.player.playing || this.#durationMs <= 0) return 0
    const diff = Math.abs(this.player.elapsedMs() - this.elapsedMs())
    return Math.min(diff, this.#durationMs - diff)
  }

  resync(atMs: number = this.elapsedMs()): void {
    if (this.player.playing && this.#clip) void this.player.play(this.#clip, this.#clamp(atMs))
  }

  keepInSync(): void {
    if (this.driftMs() > DRIFT_LIMIT_MS) this.resync()
  }

  async seek(ms: number, clip: PcmAudio | null): Promise<void> {
    const target = this.#clamp(ms)
    if (this.#master) this.#master.seek(target)
    else this.#origin = performance.now() - target
    if (this.player.playing && clip) {
      this.#clip = clip
      await this.player.play(clip, target)
    }
    this.#notify()
  }

  async unmute(clip: PcmAudio): Promise<void> {
    this.#clip = clip
    await this.player.play(clip, this.elapsedMs())
    this.#notify()
  }

  mute(): void {
    const at = this.elapsedMs()
    this.player.stop()
    this.#origin = performance.now() - at
    this.#notify()
  }

  restart(): void {
    this.player.stop()
    this.#clip = null
    this.#origin = performance.now()
    this.#master?.seek(0)
    this.#notify()
  }

  dispose(): void {
    this.player.dispose()
    this.#listeners.clear()
  }
}
