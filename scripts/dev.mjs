import { spawn } from 'node:child_process'

const services = [
  { name: 'server', args: ['run', 'dev', '-w', '@figseb/server'] },
  { name: 'web', args: ['run', 'dev', '-w', '@figseb/web'] },
]

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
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

for (const service of services) {
  const child = spawn(npm, service.args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false })
  prefix(service.name, child.stdout, process.stdout)
  prefix(service.name, child.stderr, process.stderr)
  child.on('exit', (code) => stop(code ?? 0))
  children.push(child)
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
