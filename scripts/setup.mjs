import { createWriteStream, existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
import extract from 'extract-zip'

const root = path.resolve(import.meta.dirname, '..')
const pbDir = path.join(root, 'pb')
const exe = path.join(pbDir, process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase')
const version = '0.40.6'

function log(msg) {
  console.log(`\x1b[33m●\x1b[0m ${msg}`)
}

async function downloadPocketBase() {
  if (existsSync(exe)) {
    log('PocketBase already installed')
    return
  }
  mkdirSync(pbDir, { recursive: true })
  const asset =
    process.platform === 'win32'
      ? `pocketbase_${version}_windows_amd64.zip`
      : process.platform === 'darwin'
        ? `pocketbase_${version}_darwin_${process.arch === 'arm64' ? 'arm64' : 'amd64'}.zip`
        : `pocketbase_${version}_linux_amd64.zip`
  const url = `https://github.com/pocketbase/pocketbase/releases/download/v${version}/${asset}`
  log(`Downloading PocketBase v${version}...`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`PocketBase download failed: ${res.status}`)
  const zipPath = path.join(os.tmpdir(), asset)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(zipPath))
  await extract(zipPath, { dir: pbDir })
  log('PocketBase downloaded')
}

function createSuperuser() {
  try {
    execFileSync(exe, ['superuser', 'upsert', 'admin@postpilot.local', 'PostPilot123!'], {
      cwd: pbDir,
      stdio: 'pipe',
    })
    log('PocketBase admin ready (admin@postpilot.local / PostPilot123!)')
  } catch (err) {
    // already exists is fine
    const out = `${err.stdout || ''}${err.stderr || ''}`
    if (/already|exists/i.test(out)) log('PocketBase admin already exists')
    else log(`Admin setup note: ${out.trim().split('\n').pop() || 'ok'}`)
  }
}

function ensureEnv() {
  const envPath = path.join(root, '.env')
  if (existsSync(envPath)) {
    log('.env already present')
    return
  }
  let text = readFileSync(path.join(root, '.env.example'), 'utf8')
  text = text.replace('APP_SECRET=change-me-to-a-long-random-string', `APP_SECRET=${randomBytes(32).toString('hex')}`)
  writeFileSync(envPath, text)
  log('Created .env with a random APP_SECRET')
}

try {
  await downloadPocketBase()
  ensureEnv()
  createSuperuser()
  log('Setup complete. Run: npm run dev')
} catch (err) {
  console.error(err)
  process.exit(1)
}
