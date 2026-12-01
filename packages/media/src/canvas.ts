import { FigsError } from '@figseb/core'

export type AnyCanvas = OffscreenCanvas | HTMLCanvasElement
export type Context2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export function createCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  if (typeof document === 'undefined') throw new FigsError('unsupported-browser')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export function context2d(canvas: AnyCanvas, willReadFrequently = false): Context2D {
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently }) as Context2D | null
  if (!ctx) throw new FigsError('unsupported-browser')
  return ctx
}

export async function canvasToBlob(
  canvas: AnyCanvas,
  type: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality })
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new FigsError('encode-failed'))),
      type,
      quality,
    )
  })
}

export function hasTransparency(source: CanvasImageSource, width: number, height: number): boolean {
  const probe = 64
  const canvas = createCanvas(probe, probe)
  const ctx = context2d(canvas, true)
  ctx.clearRect(0, 0, probe, probe)
  ctx.drawImage(source, 0, 0, width, height, 0, 0, probe, probe)
  const { data } = ctx.getImageData(0, 0, probe, probe)
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 255) < 250) return true
  }
  return false
}
