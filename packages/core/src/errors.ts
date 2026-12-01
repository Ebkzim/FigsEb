export const ERROR_CODES = [
  'empty-file',
  'unsupported-format',
  'file-too-large',
  'invalid-dimensions',
  'dimensions-exceeded',
  'too-many-frames',
  'duration-exceeded',
  'decode-failed',
  'encode-failed',
  'unsupported-codec',
  'no-video-track',
  'unsupported-browser',
  'permission-denied',
  'no-audio-track',
  'aborted',
] as const

export type FigsErrorCode = (typeof ERROR_CODES)[number]

export class FigsError extends Error {
  readonly code: FigsErrorCode

  constructor(code: FigsErrorCode, message?: string, options?: ErrorOptions) {
    super(message ?? code, options)
    this.name = 'FigsError'
    this.code = code
  }
}

export function isFigsError(value: unknown): value is FigsError {
  return value instanceof FigsError
}

export function toFigsError(value: unknown, fallback: FigsErrorCode): FigsError {
  if (isFigsError(value)) return value
  if (value instanceof DOMException && value.name === 'AbortError') {
    return new FigsError('aborted', value.message, { cause: value })
  }
  const message = value instanceof Error ? value.message : undefined
  return new FigsError(fallback, message, { cause: value })
}
