import { describe, expect, it } from 'vitest'
import { clampCrop, cropRect, DEFAULT_CROP, outputSide, panCrop, zoomCrop } from '../src'

const landscape = { width: 1000, height: 500 }

describe('crop', () => {
  it('centers a square on the shorter side', () => {
    expect(cropRect(landscape, DEFAULT_CROP)).toEqual({ x: 250, y: 0, side: 500 })
  })

  it('keeps the square inside the source', () => {
    const crop = clampCrop({ x: 0, y: 0, zoom: 1 }, landscape)
    expect(cropRect(landscape, crop)).toEqual({ x: 0, y: 0, side: 500 })
  })

  it('clamps zoom and invalid numbers', () => {
    expect(clampCrop({ x: Number.NaN, y: 0.5, zoom: 99 }, landscape)).toEqual({
      x: 0.5,
      y: 0.5,
      zoom: 4,
    })
    expect(clampCrop({ x: 0.5, y: 0.5, zoom: 0 }, landscape).zoom).toBe(1)
  })

  it('pans opposite to the drag in source space', () => {
    const moved = panCrop(DEFAULT_CROP, landscape, 100, 0, 500)
    expect(moved.x).toBeCloseTo(0.4)
    expect(moved.y).toBe(0.5)
  })

  it('zooms around the current center', () => {
    const zoomed = zoomCrop({ x: 0.9, y: 0.5, zoom: 1 }, landscape, 2)
    expect(zoomed.zoom).toBe(2)
    expect(cropRect(landscape, zoomed).side).toBe(250)
  })

  it('produces an even output side capped at 512', () => {
    expect(outputSide({ width: 4000, height: 3000 }, DEFAULT_CROP)).toBe(512)
    expect(outputSide({ width: 301, height: 301 }, DEFAULT_CROP)).toBe(300)
    expect(outputSide({ width: 1000, height: 600 }, { x: 0.5, y: 0.5, zoom: 4 })).toBe(150)
  })
})
