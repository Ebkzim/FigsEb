import type { Size, SniffedMedia } from '@figseb/core'
import { ascii, startsWith, u16be, u16le, u24le, u32be } from './bytes'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG = [0xff, 0xd8, 0xff]
const EBML = [0x1a, 0x45, 0xdf, 0xa3]
const AUDIO_BRANDS = new Set(['M4A ', 'M4B ', 'M4P '])
const QUICKTIME_ATOMS = new Set(['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'])
const TS_PACKET = 188
const TS_SYNC = 0x47

function sniffIsoBmff(bytes: Uint8Array): SniffedMedia | null {
  const atom = ascii(bytes, 4, 4)
  if (QUICKTIME_ATOMS.has(atom)) return { category: 'video', format: 'mov' }
  if (atom !== 'ftyp') return null
  const brand = ascii(bytes, 8, 4)
  if (AUDIO_BRANDS.has(brand)) return { category: 'audio', format: 'm4a' }
  if (brand === 'qt  ') return { category: 'video', format: 'mov' }
  return { category: 'video', format: 'mp4' }
}

function sniffMatroska(bytes: Uint8Array): SniffedMedia {
  const header = ascii(bytes, 0, Math.min(bytes.length, 64))
  if (header.includes('matroska')) return { category: 'video', format: 'mkv' }
  return { category: 'video', format: 'webm' }
}

function isMpegTs(bytes: Uint8Array): boolean {
  if (bytes.length <= TS_PACKET) return false
  const packets = Math.min(3, Math.floor(bytes.length / TS_PACKET))
  for (let i = 0; i < packets; i++) if (bytes[i * TS_PACKET] !== TS_SYNC) return false
  return true
}

function sniffMpegAudio(bytes: Uint8Array): SniffedMedia | null {
  if (ascii(bytes, 0, 3) === 'ID3') return { category: 'audio', format: 'mp3' }
  const b0 = bytes[0]
  const b1 = bytes[1]
  if (b0 !== 0xff || b1 === undefined) return null
  if ((b1 & 0xf6) === 0xf0) return { category: 'audio', format: 'aac' }
  if ((b1 & 0xe0) === 0xe0 && ((b1 >> 1) & 0x03) !== 0) return { category: 'audio', format: 'mp3' }
  return null
}

export function sniff(bytes: Uint8Array): SniffedMedia | null {
  if (startsWith(bytes, PNG)) return { category: 'image', format: 'png' }
  if (startsWith(bytes, JPEG)) return { category: 'image', format: 'jpeg' }
  const head6 = ascii(bytes, 0, 6)
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return { category: 'image', format: 'gif' }
  if (ascii(bytes, 0, 4) === 'RIFF') {
    const kind = ascii(bytes, 8, 4)
    if (kind === 'WEBP') return { category: 'image', format: 'webp' }
    if (kind === 'WAVE') return { category: 'audio', format: 'wav' }
    return null
  }
  if (ascii(bytes, 0, 4) === 'OggS') return { category: 'audio', format: 'ogg' }
  if (ascii(bytes, 0, 4) === 'fLaC') return { category: 'audio', format: 'flac' }
  if (startsWith(bytes, EBML)) return sniffMatroska(bytes)
  if (isMpegTs(bytes)) return { category: 'video', format: 'ts' }
  return sniffIsoBmff(bytes) ?? sniffMpegAudio(bytes)
}

function pngSize(bytes: Uint8Array): Size | null {
  if (ascii(bytes, 12, 4) !== 'IHDR') return null
  return { width: u32be(bytes, 16), height: u32be(bytes, 20) }
}

function gifSize(bytes: Uint8Array): Size | null {
  if (bytes.length < 10) return null
  return { width: u16le(bytes, 6), height: u16le(bytes, 8) }
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

function jpegSize(bytes: Uint8Array): Size | null {
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null
    const marker = bytes[i + 1] ?? 0
    if (marker === 0xff) {
      i += 1
      continue
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    if (SOF.has(marker)) return { height: u16be(bytes, i + 5), width: u16be(bytes, i + 7) }
    const length = u16be(bytes, i + 2)
    if (length < 2) return null
    i += 2 + length
  }
  return null
}

function webpSize(bytes: Uint8Array): Size | null {
  const chunk = ascii(bytes, 12, 4)
  if (chunk === 'VP8 ' && bytes.length >= 30) {
    return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff }
  }
  if (chunk === 'VP8L' && bytes.length >= 25) {
    const b1 = bytes[22] ?? 0
    const b2 = bytes[23] ?? 0
    const b3 = bytes[24] ?? 0
    return {
      width: 1 + ((((b1 & 0x3f) << 8) | (bytes[21] ?? 0)) >>> 0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    }
  }
  if (chunk === 'VP8X' && bytes.length >= 30) {
    return { width: 1 + u24le(bytes, 24), height: 1 + u24le(bytes, 27) }
  }
  return null
}

export function readImageSize(bytes: Uint8Array, format: string): Size | null {
  switch (format) {
    case 'png':
      return pngSize(bytes)
    case 'gif':
      return gifSize(bytes)
    case 'jpeg':
      return jpegSize(bytes)
    case 'webp':
      return webpSize(bytes)
    default:
      return null
  }
}
