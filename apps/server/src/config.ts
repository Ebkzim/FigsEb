export interface Config {
  readonly port: number
  readonly host: string
  readonly origins: readonly string[]
  readonly ffmpeg: string
  readonly trustProxy: boolean
  readonly maxUploadBytes: number
  readonly jobTtlMs: number
  readonly maxJobs: number
  readonly maxSessions: number
  readonly rateWindowMs: number
  readonly rateMax: number
}

const DEFAULT_ORIGINS = ['http://localhost:5173', 'https://ebkzim.github.io']

function int(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const origins = (env.FIGSEB_ORIGINS ?? DEFAULT_ORIGINS.join(','))
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => /^https?:\/\/[^/]+$/.test(origin))
  return {
    port: int(env.PORT, 8787, 1, 65535),
    host: env.HOST ?? '127.0.0.1',
    origins,
    ffmpeg: env.FIGSEB_FFMPEG ?? 'ffmpeg',
    trustProxy: env.FIGSEB_TRUST_PROXY === '1',
    maxUploadBytes: int(env.FIGSEB_MAX_UPLOAD_MB, 25, 1, 100) * 1024 * 1024,
    jobTtlMs: int(env.FIGSEB_JOB_TTL_S, 300, 60, 1800) * 1000,
    maxJobs: int(env.FIGSEB_MAX_JOBS, 50, 1, 1000),
    maxSessions: int(env.FIGSEB_MAX_SESSIONS, 5, 1, 100),
    rateWindowMs: int(env.FIGSEB_RATE_WINDOW_S, 600, 10, 86400) * 1000,
    rateMax: int(env.FIGSEB_RATE_MAX, 6, 1, 1000),
  }
}
