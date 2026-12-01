const BASE = (import.meta.env.VITE_FIGSEB_SERVER ?? 'http://127.0.0.1:8787').replace(/\/+$/, '')

export const relayEnabled = BASE !== ''

export type RelayErrorCode =
  | 'not-found'
  | 'rate-limited'
  | 'busy'
  | 'too-large'
  | 'unsupported'
  | 'invalid-phone'
  | 'no-audio'
  | 'convert-failed'
  | 'link-timeout'
  | 'link-failed'
  | 'send-failed'
  | 'expired'
  | 'network'

export type RelayEvent =
  | { readonly state: 'converting' }
  | { readonly state: 'ready' }
  | { readonly state: 'linking' }
  | { readonly state: 'qr'; readonly svg: string }
  | { readonly state: 'code'; readonly code: string }
  | { readonly state: 'sending'; readonly progress?: number }
  | { readonly state: 'sent' }
  | { readonly state: 'error'; readonly code: RelayErrorCode }

export type RelayMethod =
  { readonly method: 'qr' } | { readonly method: 'phone'; readonly phone: string }

export class RelayFailure extends Error {
  readonly code: RelayErrorCode

  constructor(code: RelayErrorCode) {
    super(code)
    this.code = code
  }
}

const KNOWN = new Set<RelayErrorCode>([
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
])

async function failure(res: Response): Promise<RelayFailure> {
  try {
    const body = (await res.json()) as { error?: string }
    const code = body.error as RelayErrorCode | undefined
    return new RelayFailure(code && KNOWN.has(code) ? code : 'network')
  } catch {
    return new RelayFailure('network')
  }
}

async function request(path: string, init: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new RelayFailure('network')
  }
  if (!res.ok) throw await failure(res)
  return res
}

export async function createRelayJob(blob: Blob, signal: AbortSignal): Promise<string> {
  const res = await request('/jobs', {
    method: 'POST',
    body: blob,
    headers: { 'Content-Type': blob.type === 'video/webm' ? 'video/webm' : 'video/mp4' },
    signal,
  })
  const body = (await res.json()) as { id?: unknown }
  if (typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(body.id)) {
    throw new RelayFailure('network')
  }
  return body.id
}

export async function linkRelayJob(
  id: string,
  method: RelayMethod,
  signal: AbortSignal,
): Promise<void> {
  await request(`/jobs/${id}/link`, {
    method: 'POST',
    body: JSON.stringify(method),
    headers: { 'Content-Type': 'application/json' },
    signal,
  })
}

export function watchRelayJob(id: string, onEvent: (event: RelayEvent) => void): () => void {
  const source = new EventSource(`${BASE}/jobs/${id}/events`)
  source.addEventListener('message', (message: MessageEvent<string>) => {
    try {
      onEvent(JSON.parse(message.data) as RelayEvent)
    } catch {
      return
    }
  })
  source.addEventListener('error', () => {
    if (source.readyState === EventSource.CLOSED) onEvent({ state: 'error', code: 'network' })
  })
  return () => source.close()
}

export function closeRelayJob(id: string): void {
  void fetch(`${BASE}/jobs/${id}`, { method: 'DELETE', mode: 'cors', keepalive: true }).catch(
    () => undefined,
  )
}

const MESSAGES: Record<RelayErrorCode, string> = {
  'not-found': 'sessão expirada',
  'rate-limited': 'muitas tentativas, espere um pouco',
  busy: 'servidor ocupado, tente de novo',
  'too-large': 'arquivo grande demais',
  unsupported: 'formato não suportado',
  'invalid-phone': 'número inválido',
  'no-audio': 'a figurinha precisa ter som',
  'convert-failed': 'não foi possível preparar a figurinha',
  'link-timeout': 'tempo esgotado, tente de novo',
  'link-failed': 'não foi possível conectar',
  'send-failed': 'não foi possível enviar',
  expired: 'sessão expirada',
  network: 'servidor indisponível',
}

export function relayMessage(code: RelayErrorCode): string {
  return MESSAGES[code]
}
