import { describe, expect, it } from 'vitest'
import { readImageSize, sniff } from '../src/sniff'

function bytes(...parts: (number[] | string)[]): Uint8Array {
  const out: number[] = []
  for (const part of parts) {
    if (typeof part === 'string') for (const char of part) out.push(char.charCodeAt(0))
    else out.push(...part)
  }
  return new Uint8Array(out)
}

const pad = (n: number): number[] => new Array<number>(n).fill(0)

describe('sniff', () => {
  it('detects images', () => {
    expect(sniff(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toEqual({
      category: 'image',
      format: 'png',
    })
    expect(sniff(bytes([0xff, 0xd8, 0xff, 0xe0]))?.format).toBe('jpeg')
    expect(sniff(bytes('GIF89a'))?.format).toBe('gif')
    expect(sniff(bytes('RIFF', pad(4), 'WEBP'))?.format).toBe('webp')
  })

  it('detects audio', () => {
    expect(sniff(bytes('RIFF', pad(4), 'WAVE'))).toEqual({ category: 'audio', format: 'wav' })
    expect(sniff(bytes('ID3', [3, 0]))).toEqual({ category: 'audio', format: 'mp3' })
    expect(sniff(bytes([0xff, 0xfb, 0x90]))).toEqual({ category: 'audio', format: 'mp3' })
    expect(sniff(bytes([0xff, 0xf1, 0x50]))).toEqual({ category: 'audio', format: 'aac' })
    expect(sniff(bytes('OggS'))?.format).toBe('ogg')
    expect(sniff(bytes('fLaC'))?.format).toBe('flac')
    expect(sniff(bytes(pad(4), 'ftypM4A '))).toEqual({ category: 'audio', format: 'm4a' })
  })

  it('detects video containers', () => {
    expect(sniff(bytes(pad(4), 'ftypisom'))).toEqual({ category: 'video', format: 'mp4' })
    expect(sniff(bytes(pad(4), 'ftypqt  '))?.format).toBe('mov')
    expect(sniff(bytes([0x1a, 0x45, 0xdf, 0xa3]))?.format).toBe('webm')
    expect(sniff(bytes([0x1a, 0x45, 0xdf, 0xa3], pad(8), 'B\x82', 'webm'))?.format).toBe('webm')
    expect(sniff(bytes([0x1a, 0x45, 0xdf, 0xa3], pad(8), 'B\x88', 'matroska'))?.format).toBe('mkv')
    expect(sniff(bytes(pad(4), 'ftypM4V '))?.format).toBe('mp4')
    expect(sniff(bytes(pad(4), 'ftyp3gp5'))?.format).toBe('mp4')
  })

  it('detects quicktime files without ftyp', () => {
    expect(sniff(bytes(pad(4), 'moov'))).toEqual({ category: 'video', format: 'mov' })
    expect(sniff(bytes(pad(4), 'wide'))?.format).toBe('mov')
    expect(sniff(bytes(pad(4), 'mdat'))?.format).toBe('mov')
  })

  it('detects mpeg-ts by sync bytes', () => {
    const ts = new Uint8Array(188 * 3)
    ts[0] = 0x47
    ts[188] = 0x47
    ts[376] = 0x47
    expect(sniff(ts)).toEqual({ category: 'video', format: 'ts' })
    ts[188] = 0
    expect(sniff(ts)).toBeNull()
  })

  it('rejects unknown or spoofed content', () => {
    expect(sniff(bytes('<svg xmlns'))).toBeNull()
    expect(sniff(bytes('RIFF', pad(4), 'AVI '))).toBeNull()
    expect(sniff(new Uint8Array())).toBeNull()
    expect(sniff(bytes([0xff, 0xe1]))).toBeNull()
  })
})

describe('readImageSize', () => {
  it('reads png', () => {
    const head = bytes(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      pad(4),
      'IHDR',
      [0, 0, 2, 0],
      [0, 0, 1, 0],
    )
    expect(readImageSize(head, 'png')).toEqual({ width: 512, height: 256 })
  })

  it('reads gif', () => {
    expect(readImageSize(bytes('GIF89a', [0x40, 0x01, 0xf0, 0x00]), 'gif')).toEqual({
      width: 320,
      height: 240,
    })
  })

  it('reads jpeg after app segments', () => {
    const head = bytes(
      [0xff, 0xd8],
      [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00],
      [0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80],
      pad(8),
    )
    expect(readImageSize(head, 'jpeg')).toEqual({ width: 640, height: 480 })
  })

  it('reads webp variants', () => {
    const lossy = bytes('RIFF', pad(4), 'WEBP', 'VP8 ', pad(10), [0x00, 0x02, 0x00, 0x01])
    expect(readImageSize(lossy, 'webp')).toEqual({ width: 512, height: 256 })
    const extended = bytes(
      'RIFF',
      pad(4),
      'WEBP',
      'VP8X',
      pad(8),
      [0xff, 0x01, 0x00, 0x7f, 0x00, 0x00],
    )
    expect(readImageSize(extended, 'webp')).toEqual({ width: 512, height: 128 })
    const lossless = bytes('RIFF', pad(4), 'WEBP', 'VP8L', pad(4), [0x2f, 0xff, 0xc1, 0x7f, 0x00])
    expect(readImageSize(lossless, 'webp')).toEqual({ width: 512, height: 512 })
  })

  it('returns null for truncated headers', () => {
    expect(readImageSize(bytes('GIF89a'), 'gif')).toBeNull()
    expect(readImageSize(bytes([0xff, 0xd8]), 'jpeg')).toBeNull()
    expect(readImageSize(bytes('x'), 'png')).toBeNull()
  })
})
