import type { ExportFormat } from '@figseb/core'
import { canEncodeAudio, canEncodeVideo } from 'mediabunny'

export type Capabilities = Readonly<Record<ExportFormat, boolean>>

let aacFallback: Promise<void> | null = null

export function ensureAacEncoder(): Promise<void> {
  aacFallback ??= (async () => {
    if (await canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 48_000 })) return
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
  })().catch((error: unknown) => {
    aacFallback = null
    throw error
  })
  return aacFallback
}

async function safe(check: () => Promise<boolean>): Promise<boolean> {
  try {
    return await check()
  } catch {
    return false
  }
}

export async function detectCapabilities(): Promise<Capabilities> {
  const size = { width: 512, height: 512 }
  const [avc, aac, vp9, opus] = await Promise.all([
    safe(() => canEncodeVideo('avc', size)),
    safe(async () => {
      await ensureAacEncoder()
      return canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 48_000 })
    }),
    safe(() => canEncodeVideo('vp9', size)),
    safe(() => canEncodeAudio('opus', { numberOfChannels: 1, sampleRate: 48_000 })),
  ])
  return { mp4: avc && aac, webm: vp9 && opus, webp: true }
}
