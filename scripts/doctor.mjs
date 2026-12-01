import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const NODE_MIN = [22, 12]
const ENCODERS = ['libwebp_anim', 'libopus', 'libvpx-vp9']

const ffmpegBin = process.env.FIGSEB_FFMPEG ?? 'ffmpeg'

function nodeStatus() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  const ok = major > NODE_MIN[0] || (major === NODE_MIN[0] && minor >= NODE_MIN[1])
  return {
    ok,
    detail: `node ${process.versions.node}`,
    hint: ok ? null : `instale o node ${NODE_MIN.join('.')} ou mais novo`,
  }
}

function ffmpegStatus() {
  const run = spawnSync(ffmpegBin, ['-hide_banner', '-encoders'], { encoding: 'utf8' })
  if (run.error || run.status !== 0) {
    return {
      ok: false,
      detail: 'ffmpeg não encontrado',
      hint: 'rode o setup ou instale o ffmpeg (necessário só para enviar ao whatsapp)',
    }
  }
  const missing = ENCODERS.filter((name) => !run.stdout.includes(name))
  return missing.length
    ? {
        ok: false,
        detail: `ffmpeg sem ${missing.join(', ')}`,
        hint: 'instale um ffmpeg completo (apt, brew ou winget)',
      }
    : { ok: true, detail: 'ffmpeg pronto', hint: null }
}

function depsStatus() {
  const ok = existsSync(new URL('../node_modules/.package-lock.json', import.meta.url))
  return {
    ok,
    detail: ok ? 'dependências instaladas' : 'dependências ausentes',
    hint: ok ? null : 'rode npm install',
  }
}

export function diagnose() {
  return { node: nodeStatus(), ffmpeg: ffmpegStatus(), deps: depsStatus() }
}

export function report(results, out = process.stdout) {
  for (const result of Object.values(results)) {
    out.write(
      `${result.ok ? '  ✓' : '  ✗'} ${result.detail}${result.hint ? ` — ${result.hint}` : ''}\n`,
    )
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const results = diagnose()
  report(results)
  process.exit(Object.values(results).every((result) => result.ok) ? 0 : 1)
}
