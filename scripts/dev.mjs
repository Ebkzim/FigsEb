import { spawn } from 'node:child_process'
import { diagnose, report } from './doctor.mjs'

const WEB_URL = 'http://localhost:5173'
const openBrowser = process.argv.includes('--open')
const windows = process.platform === 'win32'

const services = [
  { name: 'server', args: ['run', 'dev', '-w', '@figseb/server'] },
  { name: 'web', args: ['run', 'dev', '-w', '@figseb/web'] },
]

const children = []

function prefix(name, stream, target) {
  let buffer = ''
  stream.on('data', (chunk) => {
    buffer += chunk.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) target.write(`[${name}] ${line}\n`)
  })
}

function stop(code) {
  for (const child of children) if (!child.killed) child.kill('SIGTERM')
  process.exit(code)
}

async function waitFor(url, timeoutMs) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return true
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
  }
  return false
}

function launch(url) {
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : windows
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => undefined)
    .unref()
}

const checks = diagnose()
if (!checks.node.ok || !checks.deps.ok) {
  report(checks, process.stderr)
  process.exit(1)
}
if (!checks.ffmpeg.ok) report({ ffmpeg: checks.ffmpeg }, process.stderr)

for (const service of services) {
  const child = spawn('npm', service.args, { stdio: ['ignore', 'pipe', 'pipe'], shell: windows })
  prefix(service.name, child.stdout, process.stdout)
  prefix(service.name, child.stderr, process.stderr)
  child.on('exit', (code) => stop(code ?? 0))
  children.push(child)
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

if (await waitFor(WEB_URL, 60_000)) {
  process.stdout.write(`\n  figseb pronto em ${WEB_URL}\n\n`)
  if (openBrowser) launch(WEB_URL)
}
