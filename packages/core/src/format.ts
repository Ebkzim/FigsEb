export function formatTime(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0
  const tenths = Math.floor(safe / 100)
  const minutes = Math.floor(tenths / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`
}

export function formatSeconds(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0
  return `${(safe / 1000).toFixed(1)} s`
}

export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) ? Math.max(0, bytes) : 0
  if (safe < 1024) return `${Math.round(safe)} b`
  if (safe < 1024 * 1024) return `${Math.round(safe / 1024)} kb`
  return `${(safe / (1024 * 1024)).toFixed(1)} mb`
}

export function baseName(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? ''
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const clean = stem
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48)
  return clean || 'figurinha'
}
