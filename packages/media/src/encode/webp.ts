import { FigsError, LIMITS } from '@figseb/core'
import { canvasToBlob, context2d, type AnyCanvas } from '../canvas'

const NATIVE_QUALITIES = [0.92, 0.84, 0.76, 0.66, 0.56, 0.44, 0.32, 0.2]
const WASM_QUALITIES = [90, 80, 72, 62, 52, 40, 28, 16]

async function encodeNative(canvas: AnyCanvas, maxBytes: number): Promise<Blob | null> {
  for (const quality of NATIVE_QUALITIES) {
    const blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (blob.type !== 'image/webp') return null
    if (blob.size <= maxBytes) return blob
  }
  throw new FigsError('encode-failed')
}

async function encodeWasm(canvas: AnyCanvas, maxBytes: number): Promise<Blob> {
  const { default: encode } = await import('@jsquash/webp/encode')
  const image = context2d(canvas, true).getImageData(0, 0, canvas.width, canvas.height)
  for (const quality of WASM_QUALITIES) {
    const buffer = await encode(image, { quality, exact: 1 })
    if (buffer.byteLength <= maxBytes) return new Blob([buffer], { type: 'image/webp' })
  }
  throw new FigsError('encode-failed')
}

export async function encodeWebp(
  canvas: AnyCanvas,
  maxBytes: number = LIMITS.webpMaxBytes,
): Promise<Blob> {
  return (await encodeNative(canvas, maxBytes)) ?? encodeWasm(canvas, maxBytes)
}
