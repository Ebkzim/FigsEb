import {
  assertDimensions,
  assertDuration,
  FigsError,
  type ImageFormat,
  type VideoFormat,
  type VisualKind,
} from '@figseb/core'
import { ALL_FORMATS, BlobSource, CanvasSink, Input, type InputVideoTrack } from 'mediabunny'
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
  frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource>
  dispose(): void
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

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    for (let i = 0; i < timesMs.length && !this.#disposed; i++) yield this.#bitmap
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

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    for (const time of timesMs) {
      const frame = this.frameAt(time)
      if (frame) yield frame
    }
  }

  dispose(): void {
    this.#disposed = true
    for (const frame of this.#frames) frame.close()
  }
}

class VideoSource implements VisualSource {
  readonly kind = 'video'
  readonly hasAlpha = false
  readonly width: number
  readonly height: number
  readonly durationMs: number
  readonly hasAudio: boolean
  readonly #input: Input
  readonly #track: InputVideoTrack
  #poster: CanvasImageSource | null

  constructor(
    input: Input,
    track: InputVideoTrack,
    durationMs: number,
    hasAudio: boolean,
    poster: CanvasImageSource | null,
  ) {
    this.#input = input
    this.#track = track
    this.width = track.displayWidth
    this.height = track.displayHeight
    this.durationMs = durationMs
    this.hasAudio = hasAudio
    this.#poster = poster
  }

  frameAt(): CanvasImageSource | null {
    return this.#poster
  }

  async *frames(timesMs: readonly number[]): AsyncGenerator<CanvasImageSource> {
    const sink = new CanvasSink(this.#track, { poolSize: 2 })
    const start = await this.#track.getFirstTimestamp()
    let last: CanvasImageSource | null = null
    for await (const wrapped of sink.canvasesAtTimestamps(timesMs.map((t) => start + t / 1000))) {
      if (wrapped) last = wrapped.canvas
      if (last) yield last
    }
  }

  dispose(): void {
    this.#poster = null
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

async function openVideo(blob: Blob): Promise<VisualSource> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw new FigsError('decode-failed')
    assertDimensions({ width: track.displayWidth, height: track.displayHeight })
    const durationMs = (await input.computeDuration()) * 1000
    assertDuration(durationMs)
    const audioTrack = await input.getPrimaryAudioTrack()
    const hasAudio = audioTrack !== null && (await audioTrack.canDecode())
    const first = await new CanvasSink(track).getCanvas(await track.getFirstTimestamp())
    return new VideoSource(input, track, durationMs, hasAudio, first?.canvas ?? null)
  } catch (error) {
    input.dispose()
    if (error instanceof FigsError) throw error
    throw new FigsError('decode-failed', undefined, { cause: error })
  }
}

export async function openVisual(
  blob: Blob,
  format: ImageFormat | VideoFormat,
  head: Uint8Array,
): Promise<VisualSource> {
  if (format === 'mp4' || format === 'mov' || format === 'webm') return openVideo(blob)
  const declared = readImageSize(head, format)
  if (declared) assertDimensions(declared)
  return format === 'gif' ? openGif(blob) : openStill(blob)
}
