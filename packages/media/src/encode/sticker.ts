import {
  cropRect,
  FigsError,
  isHexColor,
  LIMITS,
  outputSide,
  toFigsError,
  visualTimeAt,
  type Crop,
  type ExportFormat,
  type TimeWindow,
  type Timeline,
} from '@figseb/core'
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
} from 'mediabunny'
import { sliceAudio, toAudioBuffer, type PcmAudio } from '../audio'
import { context2d, createCanvas, type AnyCanvas, type Context2D } from '../canvas'
import type { VisualSource } from '../visual'
import { ensureAacEncoder } from './capabilities'
import { encodeWebp } from './webp'

export interface ExportRequest {
  readonly format: ExportFormat
  readonly visual: VisualSource
  readonly crop: Crop
  readonly timeline: Timeline
  readonly window: TimeWindow
  readonly audio: PcmAudio | null
  readonly matte: string
  readonly stillAtMs?: number
  readonly onProgress?: (ratio: number) => void
  readonly signal?: AbortSignal
}

export interface ExportResult {
  readonly blob: Blob
  readonly format: ExportFormat
  readonly mimeType: string
  readonly extension: string
  readonly side: number
  readonly durationMs: number | null
  readonly hasAudio: boolean
}

const FADE_MS = 12

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new FigsError('aborted')
}

function drawFrame(
  ctx: Context2D,
  canvas: AnyCanvas,
  source: CanvasImageSource,
  request: ExportRequest,
  matte: string | null,
): void {
  const rect = cropRect(request.visual, request.crop)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (matte) {
    ctx.fillStyle = matte
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, rect.x, rect.y, rect.side, rect.side, 0, 0, canvas.width, canvas.height)
}

async function exportWebp(request: ExportRequest): Promise<ExportResult> {
  const side = LIMITS.stickerSide
  const canvas = createCanvas(side, side)
  const ctx = context2d(canvas, true)
  const time = request.stillAtMs ?? 0
  const iterator = request.visual.frames([time])
  const { value } = await iterator.next()
  await iterator.return(undefined)
  const source = value ?? request.visual.frameAt(time)
  if (!source) throw new FigsError('encode-failed')
  drawFrame(ctx, canvas, source, request, null)
  request.onProgress?.(0.5)
  const blob = await encodeWebp(canvas)
  request.onProgress?.(1)
  return {
    blob,
    format: 'webp',
    mimeType: 'image/webp',
    extension: 'webp',
    side,
    durationMs: null,
    hasAudio: false,
  }
}

async function exportVideo(request: ExportRequest): Promise<ExportResult> {
  const { format, visual, timeline, window, signal } = request
  if (timeline.source === 'none' || window.durationMs <= 0) throw new FigsError('encode-failed')
  const isMp4 = format === 'mp4'
  const matte = isMp4 ? (isHexColor(request.matte) ? request.matte : '#ffffff') : null
  if (isMp4) await ensureAacEncoder()

  const side = Math.max(LIMITS.imageMinSide, outputSide(visual, request.crop))
  const fps = visual.kind === 'still' ? 15 : 30
  const frameCount = Math.max(1, Math.ceil((window.durationMs / 1000) * fps))
  const durationSec = window.durationMs / 1000
  const canvas = createCanvas(side, side)
  const ctx = context2d(canvas)

  const output = new Output({
    format: isMp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const video = new CanvasSource(canvas, {
    codec: isMp4 ? 'avc' : 'vp9',
    bitrate: new Quality('high'),
    alpha: isMp4 ? 'discard' : 'keep',
    keyFrameInterval: 1,
  })
  output.addVideoTrack(video, { frameRate: fps })

  const audioSource = request.audio
    ? new AudioBufferSource({ codec: isMp4 ? 'aac' : 'opus', bitrate: new Quality('high') })
    : null
  if (audioSource) output.addAudioTrack(audioSource)

  try {
    await output.start()
    if (audioSource && request.audio) {
      const clip = sliceAudio(request.audio, window, { fadeMs: FADE_MS })
      await audioSource.add(toAudioBuffer(clip))
      audioSource.close()
    }

    const times = Array.from({ length: frameCount }, (_, index) =>
      visualTimeAt((index / fps) * 1000, window.startMs, timeline, visual.durationMs),
    )
    let index = 0
    for await (const frame of visual.frames(times)) {
      throwIfAborted(signal)
      if (index >= frameCount) break
      drawFrame(ctx, canvas, frame, request, matte)
      const timestamp = index / fps
      await video.add(timestamp, Math.min(1 / fps, durationSec - timestamp))
      index += 1
      request.onProgress?.(index / frameCount)
    }
    if (index === 0) throw new FigsError('encode-failed')
    video.close()
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => undefined)
    throw toFigsError(error, 'encode-failed')
  }

  const buffer = output.target.buffer
  if (!buffer) throw new FigsError('encode-failed')
  const mimeType = isMp4 ? 'video/mp4' : 'video/webm'
  return {
    blob: new Blob([buffer], { type: mimeType }),
    format,
    mimeType,
    extension: format,
    side,
    durationMs: window.durationMs,
    hasAudio: request.audio !== null,
  }
}

export async function exportSticker(request: ExportRequest): Promise<ExportResult> {
  throwIfAborted(request.signal)
  try {
    return request.format === 'webp' ? await exportWebp(request) : await exportVideo(request)
  } catch (error) {
    throw toFigsError(error, 'encode-failed')
  }
}
