import {
  assertDimensions,
  assertDuration,
  FigsError,
  LIMITS,
  type ImageFormat,
  type VideoFormat,
  type VisualKind,
} from '@figseb/core'
import {
  ALL_FORMATS,
  BlobSource,
  CanvasSink,
  Input,
  type CanvasSinkOptions,
  type InputVideoTrack,
  type WrappedCanvas,
} from 'mediabunny'
import { hasTransparency } from './canvas'
import { decodeGif, frameIndexAt } from './gif'
import { readImageSize } from './sniff'

export interface VisualSource {
  readonly kind: VisualKind
  readonly width: number
  readonly height: number
  readonly durationMs: number | null
  readonly hasAlpha: boolean
  readonly hasAudio: boolean
  frameAt(timeMs: number): CanvasImageSource | null
  poster(): CanvasImageSource | null
  thumbnails(timesMs: readonly number[], height: number): Promise<ImageBitmap[]>
  frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource>
  dispose(): void
}

async function scaledBitmap(
  source: CanvasImageSource,
  width: number,
  height: number,
  target: number,
): Promise<ImageBitmap> {
  const scale = target / Math.max(1, height)
  return createImageBitmap(source as ImageBitmapSource, {
    resizeWidth: Math.max(1, Math.round(width * scale)),
    resizeHeight: Math.max(1, Math.round(target)),
    resizeQuality: 'medium',
  })
}

class StillSource implements VisualSource {
  readonly kind = 'still'
  readonly durationMs = null
  readonly hasAudio = false
  readonly width: number
  readonly height: number
  readonly hasAlpha: boolean
  readonly #bitmap: ImageBitmap
  #disposed = false

  constructor(bitmap: ImageBitmap) {
    this.#bitmap = bitmap
    this.width = bitmap.width
    this.height = bitmap.height
    this.hasAlpha = hasTransparency(bitmap, bitmap.width, bitmap.height)
  }

  frameAt(): CanvasImageSource | null {
    return this.#disposed ? null : this.#bitmap
  }

  poster(): CanvasImageSource | null {
    return this.frameAt()
  }

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    for (let i = 0; i < timesMs.length && !this.#disposed; i++) yield this.#bitmap
  }

  async thumbnails(timesMs: readonly number[], height: number): Promise<ImageBitmap[]> {
    if (this.#disposed) return []
    const thumb = await scaledBitmap(this.#bitmap, this.width, this.height, height)
    return timesMs.map(() => thumb)
  }

  dispose(): void {
    this.#disposed = true
    this.#bitmap.close()
  }
}

class AnimationSource implements VisualSource {
  readonly kind = 'animation'
  readonly hasAudio = false
  readonly width: number
  readonly height: number
  readonly durationMs: number
  readonly hasAlpha: boolean
  readonly #frames: ImageBitmap[]
  readonly #offsets: number[]
  #disposed = false

  constructor(frames: ImageBitmap[], offsets: number[], durationMs: number) {
    const first = frames[0]
    if (!first) throw new FigsError('decode-failed')
    this.#frames = frames
    this.#offsets = offsets
    this.durationMs = durationMs
    this.width = first.width
    this.height = first.height
    this.hasAlpha = frames.some((frame) => hasTransparency(frame, frame.width, frame.height))
  }

  frameAt(timeMs: number): CanvasImageSource | null {
    if (this.#disposed) return null
    return this.#frames[frameIndexAt(this.#offsets, this.durationMs, timeMs)] ?? null
  }

  poster(): CanvasImageSource | null {
    return this.#disposed ? null : (this.#frames[0] ?? null)
  }

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    for (const time of timesMs) {
      const frame = this.frameAt(time)
      if (frame) yield frame
    }
  }

  async thumbnails(timesMs: readonly number[], height: number): Promise<ImageBitmap[]> {
    const out: ImageBitmap[] = []
    for (const time of timesMs) {
      const frame = this.frameAt(time)
      if (frame) out.push(await scaledBitmap(frame, this.width, this.height, height))
    }
    return out
  }

  dispose(): void {
    this.#disposed = true
    for (const frame of this.#frames) frame.close()
  }
}

const PREVIEW_REWIND_MS = 60
const PREVIEW_JUMP_MS = 1500

type CanvasStream = AsyncGenerator<WrappedCanvas, void, unknown>
type DecoderOptions = NonNullable<CanvasSinkOptions['decoderOptions']>

const DECODER_MODES: readonly DecoderOptions[] = [{}, { hardwareAcceleration: 'prefer-software' }]

class VideoSource implements VisualSource {
  readonly kind = 'video'
  readonly hasAlpha = false
  readonly width: number
  readonly height: number
  readonly durationMs: number
  readonly hasAudio: boolean
  readonly #input: Input
  readonly #track: InputVideoTrack
  readonly #startSec: number
  readonly #decoder: DecoderOptions
  readonly #preview: CanvasSink
  #stream: CanvasStream | null = null
  #current: CanvasImageSource | null
  #currentMs = Number.NEGATIVE_INFINITY
  #pending = false
  #disposed = false

  constructor(
    input: Input,
    track: InputVideoTrack,
    startSec: number,
    decoder: DecoderOptions,
    durationMs: number,
    hasAudio: boolean,
    poster: CanvasImageSource,
  ) {
    this.#input = input
    this.#track = track
    this.#startSec = startSec
    this.#decoder = decoder
    this.#preview = new CanvasSink(track, { poolSize: 3, decoderOptions: decoder })
    this.width = track.displayWidth
    this.height = track.displayHeight
    this.durationMs = durationMs
    this.hasAudio = hasAudio
    this.#current = poster
  }

  frameAt(timeMs: number): CanvasImageSource | null {
    if (this.#disposed) return null
    if (!this.#pending) {
      this.#pending = true
      void this.#advance(timeMs).finally(() => {
        this.#pending = false
      })
    }
    return this.#current
  }

  poster(): CanvasImageSource | null {
    return this.#disposed ? null : this.#current
  }

  async #advance(timeMs: number): Promise<void> {
    const behind = timeMs < this.#currentMs - PREVIEW_REWIND_MS
    const far = timeMs > this.#currentMs + PREVIEW_JUMP_MS
    try {
      if (!this.#stream || behind || far) {
        await this.#stream?.return()
        this.#stream = this.#preview.canvases(this.#startSec + timeMs / 1000)
      }
      while (!this.#disposed && this.#stream) {
        const next = await this.#stream.next()
        if (next.done) {
          this.#stream = null
          return
        }
        if (this.#disposed) return
        this.#current = next.value.canvas
        this.#currentMs = (next.value.timestamp - this.#startSec) * 1000
        if (this.#currentMs + next.value.duration * 1000 >= timeMs) return
      }
    } catch {
      this.#stream = null
    }
  }

  async thumbnails(timesMs: readonly number[], height: number): Promise<ImageBitmap[]> {
    if (this.#disposed) return []
    const width = Math.max(1, Math.round((this.width / Math.max(1, this.height)) * height))
    const sink = new CanvasSink(this.#track, {
      width,
      height: Math.round(height),
      fit: 'cover',
      decoderOptions: this.#decoder,
    })
    const out: ImageBitmap[] = []
    const stamps = timesMs.map((t) => this.#startSec + t / 1000)
    for await (const wrapped of sink.canvasesAtTimestamps(stamps)) {
      if (this.#disposed) break
      if (wrapped) out.push(await createImageBitmap(wrapped.canvas))
    }
    return out
  }

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    const sink = new CanvasSink(this.#track, { poolSize: 2, decoderOptions: this.#decoder })
    let last: CanvasImageSource | null = null
    const stamps = timesMs.map((t) => this.#startSec + t / 1000)
    for await (const wrapped of sink.canvasesAtTimestamps(stamps)) {
      if (this.#disposed) return
      if (wrapped) last = wrapped.canvas
      if (last) yield last
    }
  }

  dispose(): void {
    this.#disposed = true
    this.#current = null
    void this.#stream?.return().catch(() => undefined)
    this.#stream = null
    this.#input.dispose()
  }
}

async function openStill(blob: Blob): Promise<VisualSource> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch (error) {
    throw new FigsError('decode-failed', undefined, { cause: error })
  }
  try {
    assertDimensions({ width: bitmap.width, height: bitmap.height })
    return new StillSource(bitmap)
  } catch (error) {
    bitmap.close()
    throw error
  }
}

async function openGif(blob: Blob): Promise<VisualSource> {
  const gif = await decodeGif(new Uint8Array(await blob.arrayBuffer()))
  if (gif.frames.length === 1) {
    const [frame] = gif.frames
    if (frame) return new StillSource(frame)
  }
  return new AnimationSource(gif.frames, gif.offsets, gif.durationMs)
}

async function firstFrame(
  track: InputVideoTrack,
  startSec: number,
): Promise<{ decoder: DecoderOptions; poster: CanvasImageSource }> {
  let failure: unknown = null
  for (const decoder of DECODER_MODES) {
    try {
      const frame = await new CanvasSink(track, { decoderOptions: decoder }).getCanvas(startSec)
      if (frame) return { decoder, poster: frame.canvas }
    } catch (error) {
      failure = error
    }
  }
  throw new FigsError('decode-failed', 'no decodable video frame', { cause: failure })
}

async function openVideo(blob: Blob): Promise<VisualSource> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new FigsError('no-video-track')
    if (!(await track.canDecode())) throw new FigsError('unsupported-codec')
    assertDimensions({ width: track.displayWidth, height: track.displayHeight })
    const startSec = await track.getFirstTimestamp()
    const durationMs = ((await track.computeDuration()) - startSec) * 1000
    assertDuration(durationMs, LIMITS.videoMaxMs)
    const audioTrack = await input.getPrimaryAudioTrack()
    const hasAudio = audioTrack !== null && (await audioTrack.canDecode())
    const { decoder, poster } = await firstFrame(track, startSec)
    return new VideoSource(input, track, startSec, decoder, durationMs, hasAudio, poster)
  } catch (error) {
    input.dispose()
    if (error instanceof FigsError) throw error
    throw new FigsError('decode-failed', undefined, { cause: error })
  }
}

const VIDEO_FORMATS: ReadonlySet<string> = new Set<VideoFormat>(['mp4', 'mov', 'webm', 'mkv', 'ts'])

export async function openVisual(
  blob: Blob,
  format: ImageFormat | VideoFormat,
  head: Uint8Array,
): Promise<VisualSource> {
  if (VIDEO_FORMATS.has(format)) return openVideo(blob)
  const declared = readImageSize(head, format)
  if (declared) assertDimensions(declared)
  return format === 'gif' ? openGif(blob) : openStill(blob)
}
