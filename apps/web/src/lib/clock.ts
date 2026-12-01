import type { PcmAudio } from '@figseb/media'
import { PreviewPlayer } from './player'

export class PreviewClock {
  readonly player = new PreviewPlayer()
  #origin = performance.now()
  #durationMs = 0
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

  setDuration(durationMs: number): void {
    if (durationMs === this.#durationMs) return
    this.#durationMs = durationMs
    this.player.stop()
    this.#origin = performance.now()
    this.#notify()
  }

  elapsedMs(now: number = performance.now()): number {
    if (this.player.playing) return this.player.elapsedMs()
    const elapsed = Math.max(0, now - this.#origin)
    return this.#durationMs > 0 ? elapsed % this.#durationMs : 0
  }

  async seek(ms: number, clip: PcmAudio | null): Promise<void> {
    const target = this.#durationMs > 0 ? Math.min(Math.max(0, ms), this.#durationMs) : 0
    this.#origin = performance.now() - target
    if (this.player.playing && clip) await this.player.play(clip, target)
    this.#notify()
  }

  async unmute(clip: PcmAudio): Promise<void> {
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
    this.#origin = performance.now()
    this.#notify()
  }

  dispose(): void {
    this.player.dispose()
    this.#listeners.clear()
  }
}
