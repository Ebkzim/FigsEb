import { LIMITS } from './limits'
import { clamp, evenFloor, finiteOr } from './math'
import type { Crop, Size, SquareRect } from './types'

export const DEFAULT_CROP: Crop = { x: 0.5, y: 0.5, zoom: 1 }

export function clampZoom(zoom: number): number {
  return clamp(finiteOr(zoom, LIMITS.zoomMin), LIMITS.zoomMin, LIMITS.zoomMax)
}

export function cropSide(size: Size, zoom: number): number {
  return Math.min(size.width, size.height) / clampZoom(zoom)
}

export function clampCrop(crop: Crop, size: Size): Crop {
  const zoom = clampZoom(crop.zoom)
  const half = cropSide(size, zoom) / 2
  const hx = half / size.width
  const hy = half / size.height
  return {
    zoom,
    x: clamp(finiteOr(crop.x, 0.5), hx, 1 - hx),
    y: clamp(finiteOr(crop.y, 0.5), hy, 1 - hy),
  }
}

export function cropRect(size: Size, crop: Crop): SquareRect {
  const safe = clampCrop(crop, size)
  const side = cropSide(size, safe.zoom)
  return {
    x: safe.x * size.width - side / 2,
    y: safe.y * size.height - side / 2,
    side,
  }
}

export function panCrop(crop: Crop, size: Size, dx: number, dy: number, viewport: number): Crop {
  if (viewport <= 0) return clampCrop(crop, size)
  const scale = cropSide(size, crop.zoom) / viewport
  return clampCrop(
    { ...crop, x: crop.x - (dx * scale) / size.width, y: crop.y - (dy * scale) / size.height },
    size,
  )
}

export function zoomCrop(crop: Crop, size: Size, zoom: number): Crop {
  return clampCrop({ ...crop, zoom }, size)
}

export function outputSide(size: Size, crop: Crop, max: number = LIMITS.outputMaxSide): number {
  return evenFloor(Math.min(max, cropSide(size, crop.zoom)))
}
