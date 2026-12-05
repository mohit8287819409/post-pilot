import { spawn } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ffmpegStatic from 'ffmpeg-static'

const FFMPEG = ffmpegStatic

export function ffmpegAvailable() {
  return Boolean(FFMPEG && existsSync(FFMPEG))
}

function run(bin, args, { timeout = 10 * 60 * 1000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true, cwd })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('ffmpeg timed out'))
    }, timeout)

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(lastError(stderr) || `ffmpeg exited with code ${code}`))
    })
  })
}

function lastError(stderr) {
  const lines = stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const known = lines.filter((l) => /error|invalid|failed|no such|unable|cannot/i.test(l))
  return (known[0] || lines[lines.length - 1] || '').slice(0, 400)
}

export async function probeDuration(filePath) {
  // ffmpeg exits non-zero when no output file is requested, so read stderr directly.
  const probe = await new Promise((resolve) => {
    const child = spawn(FFMPEG, ['-hide_banner', '-i', filePath], { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })
    child.on('close', () => resolve(stderr))
    child.on('error', () => resolve(''))
  })
  const match = probe.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/)
  if (!match) throw new Error('Could not read the video duration')
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

export function suggestClips(duration, count = 3, maxLength = 45) {
  const safeCount = Math.max(1, Math.min(10, Number(count) || 3))
  const usable = Math.min(duration, safeCount * maxLength)
  const size = usable / safeCount
  const clips = []
  for (let i = 0; i < safeCount; i++) {
    const start = Number((i * size).toFixed(2))
    const end = Number(Math.min(duration, (i + 1) * size).toFixed(2))
    if (end - start < 3) continue
    clips.push({ start, end })
  }
  return clips
}

function escapeDrawtext(value) {
  return value.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%')
}

// Copy a usable bold font into the working folder so ffmpeg filters can use a
// relative path (Windows drive letters break ffmpeg's filter escaping).
export async function prepareFont(dir) {
  const candidates = [
    process.env.SHORTS_FONT_FILE,
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/calibrib.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (!existsSync(candidate)) continue
      await copyFile(candidate, path.join(dir, 'font.ttf'))
      return true
    } catch {
      // try the next candidate
    }
  }
  return false
}

export async function renderClip({
  sourcePath,
  outputPath,
  start,
  end,
  caption = '',
  aspect = '9:16',
  width = 1080,
  height = 1920,
  cwd,
}) {
  const duration = Math.max(0.5, Number(end) - Number(start))
  const filters = []

  filters.push(`scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`)

  if (caption.trim() && cwd) {
    const captionFile = path.join(cwd, 'caption.txt')
    await writeFile(captionFile, caption.trim(), 'utf8')
    const fontSize = Math.round(height * 0.032)
    const fontArgs = existsSync(path.join(cwd, 'font.ttf')) ? 'fontfile=font.ttf:' : ''
    filters.push(
      `drawtext=${fontArgs}textfile=caption.txt:fontcolor=white:fontsize=${fontSize}:borderw=${Math.max(
        2,
        Math.round(fontSize / 12),
      )}:bordercolor=black@0.9:box=1:boxcolor=black@0.45:boxborderw=${Math.round(
        fontSize / 2,
      )}:line_spacing=${Math.round(fontSize / 3)}:x=(w-text_w)/2:y=h-${Math.round(
        height * 0.16,
      )}-text_h`,
    )
  }

  const args = [
    '-hide_banner',
    '-y',
    '-ss',
    String(Math.max(0, Number(start))),
    '-i',
    sourcePath,
    '-t',
    String(duration),
    '-vf',
    filters.join(','),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputPath,
  ]

  await run(FFMPEG, args, { cwd })
  const info = await stat(outputPath)
  return { size: info.size, duration }
}

export async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'postpilot-shorts-'))
  try {
    return await fn(dir)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

export async function readJsonFile(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

export async function listFiles(dir) {
  if (!existsSync(dir)) return []
  return readdir(dir)
}
