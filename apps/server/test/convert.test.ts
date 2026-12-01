import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { RelayError } from '../src/errors.ts'
import {
  clipContainer,
  convertClip,
  oggArgs,
  parseProbe,
  STICKER_MAX_BYTES,
  webpArgs,
} from '../src/media/convert.ts'

function hasFfmpeg(): boolean {
  try {
    return execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { stdio: 'pipe' })
      .toString()
      .includes('libwebp_anim')
  } catch {
    return false
  }
}

const MAX_BUFFER = 64 * 1024 * 1024

function mp4Clip(audio: boolean): Buffer {
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=320x240:r=30:d=3',
  ]
  if (audio) args.push('-f', 'lavfi', '-i', 'sine=d=3', '-c:a', 'aac')
  args.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-shortest',
    '-movflags',
    'frag_keyframe+empty_moov',
    '-f',
    'mp4',
    'pipe:1',
  )
  return execFileSync('ffmpeg', args, { maxBuffer: MAX_BUFFER })
}

function alphaWebm(): Buffer {
  return execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=white@0.0:s=320x320:r=30:d=2,format=yuva420p,drawbox=x=80:y=80:w=160:h=160:color=white@1:t=fill',
      '-f',
      'lavfi',
      '-i',
      'sine=d=2',
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuva420p',
      '-c:a',
      'libopus',
      '-shortest',
      '-f',
      'webm',
      'pipe:1',
    ],
    { maxBuffer: MAX_BUFFER },
  )
}

describe('convert args', () => {
  it('builds argument lists without shell interpolation', () => {
    const webp = webpArgs('/tmp/in.mp4', '/tmp/out.webp', 448, 40)
    expect(webp).toContain('libwebp_anim')
    expect(webp[webp.indexOf('-vf') + 1]).toBe(
      'fps=15,scale=448:448:force_original_aspect_ratio=increase,crop=448:448',
    )
    expect(oggArgs('/tmp/in.mp4', '/tmp/out.ogg')).toEqual(
      expect.arrayContaining(['libopus', '48000', '0:a:0']),
    )
  })

  it('places the alpha decoder before the input', () => {
    const args = webpArgs('/tmp/in.webm', '/tmp/out.webp', 448, 40, 'libvpx-vp9')
    expect(args.indexOf('libvpx-vp9')).toBeLessThan(args.indexOf('-i'))
  })

  it('detects containers by magic bytes', () => {
    expect(clipContainer(Buffer.from('\0\0\0\x18ftypisom\0\0\0\0'))).toBe('mp4')
    expect(clipContainer(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      'webm',
    )
    expect(clipContainer(Buffer.from('<html></html> padding'))).toBeNull()
  })

  it('parses probe output', () => {
    expect(parseProbe('{"streams":[{"codec_type":"audio"}],"format":{"duration":"2.5"}}')).toEqual({
      hasAudio: true,
      duration: 2.5,
    })
    expect(parseProbe('{"streams":[{"codec_type":"audio"}],"format":{}}')).toEqual({
      hasAudio: true,
      duration: null,
    })
    expect(parseProbe('{"streams":[],"format":{"duration":"2.5"}}').hasAudio).toBe(false)
    expect(parseProbe('nope')).toEqual({ hasAudio: false, duration: null })
  })
})

describe.skipIf(!hasFfmpeg())('convertClip', () => {
  it('produces an animated webp and opus audio', async () => {
    const media = await convertClip(mp4Clip(true), 'ffmpeg')
    expect(media.webp.subarray(8, 12).toString()).toBe('WEBP')
    expect(media.webp.includes(Buffer.from('ANMF'))).toBe(true)
    expect(media.webp.length).toBeLessThanOrEqual(STICKER_MAX_BYTES)
    expect(media.ogg.subarray(0, 4).toString()).toBe('OggS')
    expect(media.seconds).toBe(3)
  }, 60_000)

  it('keeps transparency from webm clips', async () => {
    const media = await convertClip(alphaWebm(), 'ffmpeg')
    expect(media.webp.subarray(12, 16).toString()).toBe('VP8X')
    expect((media.webp[20] ?? 0) & 0x10).toBe(0x10)
    expect(media.ogg.subarray(0, 4).toString()).toBe('OggS')
  }, 60_000)

  it('rejects clips without sound', async () => {
    await expect(convertClip(mp4Clip(false), 'ffmpeg')).rejects.toMatchObject({ code: 'no-audio' })
  }, 60_000)

  it('rejects unknown input', async () => {
    await expect(convertClip(Buffer.from('not a video at all'), 'ffmpeg')).rejects.toBeInstanceOf(
      RelayError,
    )
  })
})
