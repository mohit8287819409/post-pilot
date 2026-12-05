import { spawn, execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const pbDir = path.join(root, 'pb')
const pbExe = path.join(pbDir, process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase')

// The PocketBase port follows PB_URL so two local projects can run side by
// side without fighting over the same socket.
function pbHttpTarget() {
  try {
    const env = readFileSync(path.join(root, '.env'), 'utf8')
    const match = env.match(/^PB_URL=(.+)$/m)
    const url = match ? new URL(match[1].trim()) : new URL('http://127.0.0.1:8090')
    return `${url.hostname || '127.0.0.1'}:${url.port || '8090'}`
  } catch {
    return '127.0.0.1:8090'
  }
}

function log(msg) {
  console.log(`\x1b[33m●\x1b[0m ${msg}`)
}

if (!existsSync(pbExe) || !existsSync(path.join(root, '.env'))) {
  log('First run detected, setting up PocketBase...')
  execFileSync(process.execPath, [path.join(root, 'scripts', 'setup.mjs')], { stdio: 'inherit' })
}

const children = []

function start(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    ...options,
  })
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.log(`\n[${name}] stopped (${code})`)
      shutdown(code ?? 0)
    }
  })
  children.push({ name, child })
  return child
}

let shuttingDown = false
function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const { child } of children) {
    try {
      if (!child.killed) child.kill()
    } catch {
      // ignore
    }
  }
  setTimeout(() => process.exit(code), 400)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

log('Starting PocketBase...')
start('pocketbase', pbExe, ['serve', `--http=${pbHttpTarget()}`], { cwd: pbDir })

await new Promise((r) => setTimeout(r, 900))

log('Starting API...')
start('api', process.execPath, ['--watch', path.join(root, 'server', 'index.js')])

log('Starting frontend...')
start('web', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev:client'], {
  shell: process.platform === 'win32',
})

console.log('\n  Open  →  \x1b[33mhttp://localhost:5174\x1b[0m\n')
