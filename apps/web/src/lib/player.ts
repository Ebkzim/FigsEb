import type { TimeWindow } from '@figseb/core'
import type { PcmAudio } from '@figseb/media'

export class PreviewPlayer {
  #context: AudioContext | null = null
  #node: AudioBufferSourceNode | null = null
  #buffer: AudioBuffer | null = null
  #source: PcmAudio | null = null
  #startedAt = 0
  #durationMs = 0

  get playing(): boolean {
    return this.#node !== null
  }

  async play(audio: PcmAudio, window: TimeWindow): Promise<void> {
    this.stop()
    this.#context ??= new AudioContext()
    if (this.#context.state === 'suspended') await this.#context.resume()
    if (this.#source !== audio || !this.#buffer) {
      this.#buffer = this.#context.createBuffer(
        1,
        Math.max(1, audio.samples.length),
        audio.sampleRate,
      )
      this.#buffer.copyToChannel(audio.samples as Float32Array<ArrayBuffer>, 0)
      this.#source = audio
    }
    const node = this.#context.createBufferSource()
    const start = window.startMs / 1000
    node.buffer = this.#buffer
    node.loop = true
    node.loopStart = start
    node.loopEnd = start + window.durationMs / 1000
    node.connect(this.#context.destination)
    node.start(0, start)
    this.#node = node
    this.#durationMs = window.durationMs
    this.#startedAt = this.#context.currentTime
  }

  elapsedMs(): number {
    if (!this.#context || !this.#node || this.#durationMs <= 0) return 0
    return ((this.#context.currentTime - this.#startedAt) * 1000) % this.#durationMs
  }

  stop(): void {
    if (!this.#node) return
    try {
      this.#node.stop()
    } catch {
      return
    } finally {
      this.#node.disconnect()
      this.#node = null
    }
  }

  dispose(): void {
    this.stop()
    this.#buffer = null
    this.#source = null
    void this.#context?.close().catch(() => undefined)
    this.#context = null
  }
}
