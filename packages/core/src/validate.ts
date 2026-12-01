import { FigsError } from './errors'
import { LIMITS } from './limits'
import type { MediaCategory, Size } from './types'

const BYTE_LIMITS: Record<MediaCategory, number> = {
  image: LIMITS.imageBytes,
  video: LIMITS.videoBytes,
  audio: LIMITS.audioBytes,
}

export function maxBytesFor(category: MediaCategory): number {
  return BYTE_LIMITS[category]
}

export function assertFileSize(category: MediaCategory, bytes: number): void {
  if (!Number.isFinite(bytes) || bytes <= 0) throw new FigsError('empty-file')
  if (bytes > BYTE_LIMITS[category]) throw new FigsError('file-too-large')
}

export function assertDimensions(size: Size): void {
  const { width, height } = size
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    throw new FigsError('invalid-dimensions')
  }
  if (width < LIMITS.imageMinSide || height < LIMITS.imageMinSide) {
    throw new FigsError('invalid-dimensions')
  }
  if (width > LIMITS.imageMaxSide || height > LIMITS.imageMaxSide) {
    throw new FigsError('dimensions-exceeded')
  }
  if (width * height > LIMITS.imageMaxPixels) throw new FigsError('dimensions-exceeded')
}

export function assertDuration(durationMs: number, maxMs: number = LIMITS.mediaMaxMs): void {
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new FigsError('decode-failed')
  if (durationMs > maxMs) throw new FigsError('duration-exceeded')
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value)
}
