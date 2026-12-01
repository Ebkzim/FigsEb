import { assertDimensions, FigsError, LIMITS } from '@figseb/core'
import { decompressFrames, parseGIF, type ParsedFrame, type ParsedGif } from 'gifuct-js'

export const GIF_MIN_DELAY_MS = 20
export const GIF_FALLBACK_DELAY_MS = 100

export function normalizeGifDelay(delayMs: number): number {
  if (!Number.isFinite(delayMs) || delayMs < GIF_MIN_DELAY_MS) return GIF_FALLBACK_DELAY_MS
  return delayMs
}

export function frameOffsets(delays: readonly number[]): { offsets: number[]; durationMs: number } {
  const offsets: number[] = []
  let total = 0
  for (const delay of delays) {
    offsets.push(total)
    total += normalizeGifDelay(delay)
  }
  return { offsets, durationMs: total }
}

export function frameIndexAt(
  offsets: readonly number[],
  durationMs: number,
  timeMs: number,
): number {
  if (offsets.length <= 1 || durationMs <= 0) return 0
  const t = ((timeMs % durationMs) + durationMs) % durationMs
  let low = 0
  let high = offsets.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if ((offsets[mid] ?? 0) <= t) low = mid
    else high = mid - 1
  }
  return low
}

export interface DecodedGif {
  readonly width: number
  readonly height: number
  readonly frames: ImageBitmap[]
  readonly offsets: number[]
  readonly durationMs: number
}

export async function decodeGif(bytes: Uint8Array): Promise<DecodedGif> {
  let parsed: ParsedGif
  let raw: ParsedFrame[]
  try {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    parsed = parseGIF(buffer as ArrayBuffer)
    raw = decompressFrames(parsed, true)
  } catch (error) {
    throw new FigsError('decode-failed', undefined, { cause: error })
  }
  const width = parsed.lsd.width
  const height = parsed.lsd.height
  assertDimensions({ width, height })
  if (raw.length === 0) throw new FigsError('decode-failed')
  if (raw.length > LIMITS.gifMaxFrames) throw new FigsError('too-many-frames')
  if (width * height * 4 * raw.length > LIMITS.gifMaxDecodedBytes) {
    throw new FigsError('dimensions-exceeded')
  }

  const canvas = new Uint8ClampedArray(width * height * 4)
  const frames: ImageBitmap[] = []
  let restore: Uint8ClampedArray | null = null
  let previous: ParsedFrame | null = null

  try {
    for (const frame of raw) {
      if (previous) {
        if (previous.disposalType === 2) clearRect(canvas, width, height, previous.dims)
        else if (previous.disposalType === 3 && restore) canvas.set(restore)
      }
      restore = frame.disposalType === 3 ? canvas.slice() : null
      blit(canvas, width, height, frame.patch, frame.dims)
      frames.push(await createImageBitmap(new ImageData(canvas.slice(), width, height)))
      previous = frame
    }
  } catch (error) {
    for (const bitmap of frames) bitmap.close()
    throw new FigsError('decode-failed', undefined, { cause: error })
  }

  const { offsets, durationMs } = frameOffsets(raw.map((frame) => frame.delay))
  return { width, height, frames, offsets, durationMs }
}

interface Dims {
  readonly top: number
  readonly left: number
  readonly width: number
  readonly height: number
}

function clearRect(canvas: Uint8ClampedArray, width: number, height: number, dims: Dims): void {
  const x1 = Math.min(width, dims.left + dims.width)
  const y1 = Math.min(height, dims.top + dims.height)
  for (let y = Math.max(0, dims.top); y < y1; y++) {
    canvas.fill(0, (y * width + Math.max(0, dims.left)) * 4, (y * width + x1) * 4)
  }
}

function blit(
  canvas: Uint8ClampedArray,
  width: number,
  height: number,
  patch: Uint8ClampedArray,
  dims: Dims,
): void {
  for (let y = 0; y < dims.height; y++) {
    const ty = dims.top + y
    if (ty < 0 || ty >= height) continue
    for (let x = 0; x < dims.width; x++) {
      const tx = dims.left + x
      if (tx < 0 || tx >= width) continue
      const src = (y * dims.width + x) * 4
      if ((patch[src + 3] ?? 0) === 0) continue
      const dst = (ty * width + tx) * 4
      canvas[dst] = patch[src] ?? 0
      canvas[dst + 1] = patch[src + 1] ?? 0
      canvas[dst + 2] = patch[src + 2] ?? 0
      canvas[dst + 3] = patch[src + 3] ?? 0
    }
  }
}
