import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { relayCode, RelayError, type RelayErrorCode } from '../errors.ts'
import type { StickerMedia } from '../media/convert.ts'
import type { LinkMethod } from '../whatsapp/session.ts'

export type JobEvent =
  | { readonly state: 'converting' }
  | { readonly state: 'ready' }
  | { readonly state: 'linking' }
  | { readonly state: 'qr'; readonly svg: string }
  | { readonly state: 'code'; readonly code: string }
  | { readonly state: 'sending'; readonly progress: number }
  | { readonly state: 'sent' }
  | { readonly state: 'error'; readonly code: RelayErrorCode }

export interface JobDeps {
  readonly convert: (mp4: Uint8Array) => Promise<StickerMedia>
  readonly deliver: (
    media: Promise<StickerMedia>,
    method: LinkMethod,
    events: {
      onQr: (qr: string) => void
      onCode: (code: string) => void
      onLinked: () => void
      onProgress: (ratio: number) => void
    },
    signal: AbortSignal,
  ) => Promise<void>
  readonly renderQr: (qr: string) => Promise<string>
}

export class Job extends EventEmitter<{ event: [JobEvent] }> {
  readonly id = randomBytes(16).toString('base64url')
  readonly ip: string
  readonly expiresAt: number
  #last: JobEvent = { state: 'converting' }
  #media: Promise<StickerMedia>
  #link: AbortController | null = null
  #closed = false
  readonly #deps: JobDeps

  constructor(ip: string, mp4: Uint8Array, expiresAt: number, deps: JobDeps) {
    super()
    this.ip = ip
    this.expiresAt = expiresAt
    this.#deps = deps
    this.#media = deps.convert(mp4)
    this.#media.then(
      () => {
        if (!this.#link) this.#emit({ state: 'ready' })
      },
      (error: unknown) => this.#emit({ state: 'error', code: relayCode(error, 'convert-failed') }),
    )
  }

  get last(): JobEvent {
    return this.#last
  }

  get linking(): boolean {
    return this.#link !== null
  }

  get closed(): boolean {
    return this.#closed
  }

  #emit(event: JobEvent): void {
    if (this.#closed) return
    this.#last = event
    this.emit('event', event)
  }

  async link(method: LinkMethod): Promise<void> {
    if (this.#closed) throw new RelayError('expired')
    this.#link?.abort()
    const controller = new AbortController()
    this.#link = controller
    this.#emit({ state: 'linking' })
    try {
      await this.#deps.deliver(
        this.#media,
        method,
        {
          onQr: (qr) => {
            void this.#deps.renderQr(qr).then((svg) => {
              if (!controller.signal.aborted) this.#emit({ state: 'qr', svg })
            })
          },
          onCode: (code) => this.#emit({ state: 'code', code }),
          onLinked: () => this.#emit({ state: 'sending', progress: 0 }),
          onProgress: (ratio) =>
            this.#emit({ state: 'sending', progress: Math.min(1, Math.max(0, ratio)) }),
        },
        controller.signal,
      )
      if (!controller.signal.aborted) this.#emit({ state: 'sent' })
    } catch (error) {
      if (!controller.signal.aborted)
        this.#emit({ state: 'error', code: relayCode(error, 'link-failed') })
    } finally {
      if (this.#link === controller) this.#link = null
    }
  }

  close(reason: RelayErrorCode | null = null): void {
    if (this.#closed) return
    if (reason) this.#emit({ state: 'error', code: reason })
    this.#closed = true
    this.#link?.abort()
    this.#link = null
    this.removeAllListeners()
  }
}
