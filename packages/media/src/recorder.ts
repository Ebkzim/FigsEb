import { FigsError, LIMITS } from '@figseb/core'

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/webm',
]

export interface Recording {
  readonly blob: Blob
  readonly durationMs: number
}

export function canRecord(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  )
}

export class MicRecorder {
  #stream: MediaStream | null = null
  #recorder: MediaRecorder | null = null
  #context: AudioContext | null = null
  #analyser: AnalyserNode | null = null
  #levels: Uint8Array<ArrayBuffer> | null = null
  #chunks: Blob[] = []
  #startedAt = 0
  #timer: ReturnType<typeof setTimeout> | null = null
  #done: Promise<Recording> | null = null
  #cancelled = false

  get elapsedMs(): number {
    return this.#startedAt ? performance.now() - this.#startedAt : 0
  }

  async start(onLimit: () => void): Promise<void> {
    if (!canRecord()) throw new FigsError('unsupported-browser')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      if (this.#cancelled) {
        stream.getTracks().forEach((track) => track.stop())
        throw new FigsError('aborted')
      }
      this.#stream = stream
    } catch (error) {
      if (error instanceof FigsError) throw error
      const denied = error instanceof DOMException && error.name === 'NotAllowedError'
      throw new FigsError(denied ? 'permission-denied' : 'unsupported-browser', undefined, {
        cause: error,
      })
    }
    const mimeType = MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type))
    const recorder = new MediaRecorder(this.#stream, mimeType ? { mimeType } : undefined)
    this.#recorder = recorder
    this.#chunks = []
    this.#done = new Promise((resolve, reject) => {
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) this.#chunks.push(event.data)
      })
      recorder.addEventListener('stop', () => {
        const durationMs = this.elapsedMs
        const blob = new Blob(this.#chunks, { type: recorder.mimeType || 'audio/webm' })
        this.#release()
        if (blob.size === 0) reject(new FigsError('empty-file'))
        else resolve({ blob, durationMs })
      })
      recorder.addEventListener('error', () => {
        this.#release()
        reject(new FigsError('decode-failed'))
      })
    })
    this.#context = new AudioContext()
    this.#analyser = this.#context.createAnalyser()
    this.#analyser.fftSize = 256
    this.#levels = new Uint8Array(this.#analyser.fftSize)
    this.#context.createMediaStreamSource(this.#stream).connect(this.#analyser)
    recorder.start(250)
    this.#startedAt = performance.now()
    this.#timer = setTimeout(onLimit, LIMITS.recordMaxMs)
  }

  level(): number {
    if (!this.#analyser || !this.#levels) return 0
    this.#analyser.getByteTimeDomainData(this.#levels)
    let peak = 0
    for (const value of this.#levels) peak = Math.max(peak, Math.abs(value - 128))
    return Math.min(1, peak / 96)
  }

  async stop(): Promise<Recording> {
    if (!this.#recorder || !this.#done) throw new FigsError('empty-file')
    if (this.#recorder.state !== 'inactive') this.#recorder.stop()
    return this.#done
  }

  cancel(): void {
    this.#cancelled = true
    this.#done?.catch(() => undefined)
    if (this.#recorder && this.#recorder.state !== 'inactive') this.#recorder.stop()
    this.#release()
  }

  #release(): void {
    if (this.#timer) clearTimeout(this.#timer)
    this.#timer = null
    this.#stream?.getTracks().forEach((track) => track.stop())
    this.#stream = null
    void this.#context?.close().catch(() => undefined)
    this.#context = null
    this.#analyser = null
    this.#startedAt = 0
  }
}
