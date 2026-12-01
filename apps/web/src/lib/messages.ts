import { toFigsError, type FigsErrorCode } from '@figseb/core'

const MESSAGES: Record<FigsErrorCode, string> = {
  'empty-file': 'arquivo vazio',
  'unsupported-format': 'formato não suportado',
  'file-too-large': 'arquivo grande demais',
  'invalid-dimensions': 'imagem pequena demais',
  'dimensions-exceeded': 'imagem grande demais',
  'too-many-frames': 'gif com quadros demais',
  'duration-exceeded': 'mídia longa demais',
  'decode-failed': 'não foi possível ler o arquivo',
  'encode-failed': 'não foi possível gerar a figurinha',
  'unsupported-codec': 'seu navegador não lê o codec desse vídeo',
  'no-video-track': 'esse arquivo não tem imagem',
  'unsupported-browser': 'seu navegador não suporta isso',
  'permission-denied': 'acesso ao microfone negado',
  'no-audio-track': 'esse arquivo não tem som',
  aborted: 'cancelado',
}

export function messageFor(error: unknown): string {
  return MESSAGES[toFigsError(error, 'decode-failed').code]
}

export function reportError(context: string, error: unknown): void {
  const chain: unknown[] = []
  let current: unknown = error
  while (current !== undefined && current !== null && chain.length < 5) {
    chain.push(current)
    current = current instanceof Error ? current.cause : undefined
  }
  console.error(`[figseb] ${context}`, ...chain)
}

export function isAbort(error: unknown): boolean {
  return toFigsError(error, 'decode-failed').code === 'aborted'
}
