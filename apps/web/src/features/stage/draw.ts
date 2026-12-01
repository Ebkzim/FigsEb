import { cropRect, type Crop, type Size } from '@figseb/core'

const CELL = 12

export function paintChecker(
  ctx: CanvasRenderingContext2D,
  side: number,
  a: string,
  b: string,
): void {
  ctx.fillStyle = a
  ctx.fillRect(0, 0, side, side)
  ctx.fillStyle = b
  const cell = CELL * (side / ctx.canvas.clientWidth || 1)
  for (let y = 0; y * cell < side; y++) {
    for (let x = (y % 2) * 1; x * cell < side; x += 2) ctx.fillRect(x * cell, y * cell, cell, cell)
  }
}

export function paintSource(
  ctx: CanvasRenderingContext2D,
  side: number,
  source: CanvasImageSource,
  size: Size,
  crop: Crop,
): void {
  const rect = cropRect(size, crop)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'medium'
  ctx.drawImage(source, rect.x, rect.y, rect.side, rect.side, 0, 0, side, side)
}

export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
