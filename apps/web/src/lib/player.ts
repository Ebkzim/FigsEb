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

  async play(clip: PcmAudio, offsetMs: number): Promise<void> {
    this.stop()
    this.#context ??= new AudioContext()
    if (this.#context.state === 'suspended') await this.#context.resume()
    if (this.#source !== clip || !this.#buffer) {
      this.#buffer = this.#context.createBuffer(
        1,
        Math.max(1, clip.samples.length),
        clip.sampleRate,
      )
      this.#buffer.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0)
      this.#source = clip
    }
    const duration = this.#buffer.duration
    const offset = duration > 0 ? (offsetMs / 1000) % duration : 0
    const node = this.#context.createBufferSource()
    node.buffer = this.#buffer
    node.loop = true
    node.connect(this.#context.destination)
    node.start(0, offset)
    this.#node = node
    this.#durationMs = duration * 1000
    this.#startedAt = this.#context.currentTime - offset
  }

  elapsedMs(): number {
    if (!this.#context || !this.#node || this.#durationMs <= 0) return 0
    return ((this.#context.currentTime - this.#startedAt) * 1000) % this.#durationMs
  }

  stop(): void {
    const node = this.#node
    if (!node) return
    this.#node = null
    try {
      node.stop()
    } catch {
      return
    } finally {
      node.disconnect()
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
