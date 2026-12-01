import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RelayError } from '../errors.ts'

export const STICKER_MAX_BYTES = 700 * 1024
export const CLIP_MAX_SECONDS = 10
export const STICKER_FPS = 15
export const WEBP_EFFORT = 4

export interface StickerMedia {
  readonly webp: Buffer
  readonly ogg: Buffer
  readonly seconds: number
}

export const WEBP_LADDER: readonly { side: number; quality: number }[] = [
  { side: 448, quality: 45 },
  { side: 448, quality: 32 },
  { side: 384, quality: 30 },
  { side: 320, quality: 25 },
  { side: 256, quality: 20 },
]

export type ClipContainer = 'mp4' | 'webm'

export const CLIP_TYPES: Readonly<Record<ClipContainer, string>> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
}

const EBML = [0x1a, 0x45, 0xdf, 0xa3]

export function clipContainer(bytes: Uint8Array): ClipContainer | null {
  if (bytes.length < 12) return null
  if (Buffer.from(bytes.subarray(4, 8)).toString('latin1') === 'ftyp') return 'mp4'
  if (EBML.every((value, index) => bytes[index] === value)) return 'webm'
  return null
}

export function webpArgs(
  input: string,
  output: string,
  side: number,
  quality: number,
  decoder: string | null = null,
): string[] {
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    ...(decoder ? ['-c:v', decoder] : []),
    '-i',
    input,
    '-t',
    String(CLIP_MAX_SECONDS),
    '-an',
    '-vf',
    `fps=${STICKER_FPS},scale=${side}:${side}:force_original_aspect_ratio=increase,crop=${side}:${side}`,
    '-c:v',
    'libwebp_anim',
    '-loop',
    '0',
    '-quality',
    String(quality),
    '-compression_level',
    String(WEBP_EFFORT),
    output,
  ]
}

export function oggArgs(input: string, output: string): string[] {
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    '-i',
    input,
    '-t',
    String(CLIP_MAX_SECONDS),
    '-vn',
    '-map',
    '0:a:0',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-c:a',
    'libopus',
    '-b:a',
    '48k',
    output,
  ]
}

export function probeArgs(input: string): string[] {
  return [
    '-v',
    'error',
    '-select_streams',
    'a:0',
    '-show_entries',
    'stream=codec_type:format=duration',
    '-of',
    'json',
    input,
  ]
}

export interface ProbeResult {
  readonly hasAudio: boolean
  readonly duration: number | null
}

export function parseProbe(output: string): ProbeResult {
  try {
    const parsed = JSON.parse(output) as { streams?: unknown[]; format?: { duration?: string } }
    const duration = Number.parseFloat(parsed.format?.duration ?? '')
    return {
      hasAudio: (parsed.streams?.length ?? 0) > 0,
      duration: Number.isFinite(duration) && duration > 0 ? duration : null,
    }
  } catch {
    return { hasAudio: false, duration: null }
  }
}

function run(bin: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 4096) stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString()
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(stdout)
      else reject(new Error(stderr.trim() || `${bin} exited with ${code}`))
    })
  })
}

const ALPHA_DECODERS: Readonly<Record<ClipContainer, readonly (string | null)[]>> = {
  mp4: [null],
  webm: ['libvpx-vp9', null],
}

async function encodeWebp(
  ffmpeg: string,
  input: string,
  output: string,
  container: ClipContainer,
  step: { side: number; quality: number },
): Promise<void> {
  let failure: unknown = null
  for (const decoder of ALPHA_DECODERS[container]) {
    try {
      await run(ffmpeg, webpArgs(input, output, step.side, step.quality, decoder), 120_000)
      return
    } catch (error) {
      failure = error
    }
  }
  throw new RelayError('convert-failed', { cause: failure })
}

export async function convertClip(
  clip: Uint8Array,
  ffmpeg: string,
  ffprobe = ffmpeg.replace(/ffmpeg$/, 'ffprobe'),
): Promise<StickerMedia> {
  const container = clipContainer(clip)
  if (!container) throw new RelayError('unsupported')
  const dir = await mkdtemp(join(tmpdir(), 'figseb-'))
  try {
    const input = join(dir, `in.${container}`)
    const ogg = join(dir, 'sound.ogg')
    const webp = join(dir, 'sticker.webp')
    await writeFile(input, clip, { mode: 0o600 })
    const source = parseProbe(await run(ffprobe, probeArgs(input), 15_000).catch(() => ''))
    if (!source.hasAudio) throw new RelayError('no-audio')
    await run(ffmpeg, oggArgs(input, ogg), 60_000).catch((error: unknown) => {
      throw new RelayError('no-audio', { cause: error })
    })
    const sound = parseProbe(await run(ffprobe, probeArgs(ogg), 15_000).catch(() => ''))
    if (!sound.hasAudio || sound.duration === null) throw new RelayError('no-audio')
    const duration = sound.duration
    for (const step of WEBP_LADDER) {
      await encodeWebp(ffmpeg, input, webp, container, step)
      const sticker = await readFile(webp)
      if (sticker.length <= STICKER_MAX_BYTES) {
        return {
          webp: sticker,
          ogg: await readFile(ogg),
          seconds: Math.max(1, Math.round(Math.min(duration, CLIP_MAX_SECONDS))),
        }
      }
    }
    throw new RelayError('convert-failed')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
