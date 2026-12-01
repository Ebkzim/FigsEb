export const RELAY_ERRORS = [
  'not-found',
  'rate-limited',
  'busy',
  'too-large',
  'unsupported',
  'invalid-phone',
  'no-audio',
  'convert-failed',
  'link-timeout',
  'link-failed',
  'send-failed',
  'expired',
] as const

export type RelayErrorCode = (typeof RELAY_ERRORS)[number]

const STATUS: Record<RelayErrorCode, number> = {
  'not-found': 404,
  'rate-limited': 429,
  busy: 503,
  'too-large': 413,
  unsupported: 415,
  'invalid-phone': 400,
  'no-audio': 422,
  'convert-failed': 422,
  'link-timeout': 408,
  'link-failed': 502,
  'send-failed': 502,
  expired: 410,
}

export class RelayError extends Error {
  readonly code: RelayErrorCode

  constructor(code: RelayErrorCode, options?: ErrorOptions) {
    super(code, options)
    this.name = 'RelayError'
    this.code = code
  }

  get status(): number {
    return STATUS[this.code]
  }
}

export function relayCode(error: unknown, fallback: RelayErrorCode): RelayErrorCode {
  return error instanceof RelayError ? error.code : fallback
}
