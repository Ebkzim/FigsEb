const MIB = 1024 * 1024

export const LIMITS = {
  imageBytes: 20 * MIB,
  videoBytes: 2048 * MIB,
  audioBytes: 25 * MIB,
  imageMinSide: 16,
  imageMaxSide: 8000,
  imageMaxPixels: 40_000_000,
  gifMaxFrames: 300,
  gifMaxDecodedBytes: 256 * MIB,
  mediaMaxMs: 180_000,
  videoMaxMs: 600_000,
  windowMinMs: 100,
  outputMaxSide: 512,
  stickerSide: 512,
  recordMaxMs: 30_000,
  webpMaxBytes: 100 * 1024,
  zoomMin: 1,
  zoomMax: 4,
} as const

export const WINDOW_LENGTHS = [5000, 10000] as const

export type WindowLength = (typeof WINDOW_LENGTHS)[number]

export const DEFAULT_WINDOW_LENGTH: WindowLength = 10000
