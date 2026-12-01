import { PreviewPlayer } from './player'

export class PreviewClock {
  readonly player = new PreviewPlayer()
  #origin = performance.now()

  elapsedMs(now: number, durationMs: number): number {
    if (this.player.playing) return this.player.elapsedMs()
    const elapsed = Math.max(0, now - this.#origin)
    return durationMs > 0 ? elapsed % durationMs : elapsed
  }

  restart(): void {
    this.#origin = performance.now()
  }

  dispose(): void {
    this.player.dispose()
  }
}
