/**
 * Quality Control Engine
 *
 * Inspects generated scenes (images / animated clips) before they are
 * assembled into the final video. Scenes that fail are regenerated.
 *
 * Checks performed:
 *  1. File size / not empty
 *  2. Image dimensions (must match aspect ratio)
 *  3. Image is not blank / corrupted
 *  4. Duration is sane for animated clips
 *
 * Because this server runs on a local PC without a vision model, the QC uses
 * heuristics (file size, dimensions, ffmpeg probe) plus an optional LLM
 * description check when GEMINI_API_KEY is available.
 */

import ffmpegStatic from 'ffmpeg-static'
import { spawn } from 'node:child_process'

const FFMPEG = ffmpegStatic

// Minimum acceptable file size in bytes for a scene image/clip
const MIN_IMAGE_BYTES = 8_000
const MIN_VIDEO_BYTES = 20_000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function runFfmpeg(args, { timeout = 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true })
    let stderr = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error('ffmpeg timed out')) }, timeout)
    child.stderr.on('data', (chunk) => { stderr += chunk.toString() })
    child.on('error', (err) => { clearTimeout(timer); reject(err) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stderr })
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-300)}`))
    })
  })
}

/**
 * Probe a media file for width, height, duration and whether it has a video
 * stream. Returns null on failure.
 */
export async function probeMedia(filePath) {
  try {
    const stderr = await new Promise((resolve) => {
      const child = spawn(FFMPEG, ['-hide_banner', '-i', filePath], { windowsHide: true })
      let out = ''
      child.stderr.on('data', (chunk) => { out += chunk.toString() })
      child.on('close', () => resolve(out))
      child.on('error', () => resolve(''))
    })
    const dimMatch = stderr.match(/Video:.*?(\d{2,5})x(\d{2,5})/)
    const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/)
    const hasVideo = /Video:/.test(stderr)
    return {
      width: dimMatch ? Number(dimMatch[1]) : null,
      height: dimMatch ? Number(dimMatch[2]) : null,
      duration: durMatch ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]) : null,
      hasVideo,
    }
  } catch {
    return null
  }
}

/**
 * Check whether an image buffer looks blank or corrupted by checking file
 * size and, if ffmpeg is available, decoding it.
 */
export async function inspectImage(buffer, { aspect = '9:16' } = {}) {
  const issues = []
  if (!buffer || buffer.length < MIN_IMAGE_BYTES) {
    issues.push(`file too small (${buffer ? buffer.length : 0} bytes)`)
    return { passed: false, issues }
  }
  const expected = aspect === '16:9' ? 16 / 9 : aspect === '1:1' ? 1 : 9 / 16
  // Write to a temp file and probe with ffmpeg to verify it decodes
  const { writeFile, mkdtemp, rm } = await import('node:fs/promises')
  const os = await import('node:os')
  const path = await import('node:path')
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pp-qc-'))
  const file = path.join(dir, 'scene.jpg')
  try {
    await writeFile(file, buffer)
    const info = await probeMedia(file)
    if (!info || !info.hasVideo) {
      issues.push('image could not be decoded')
    } else if (info.width && info.height) {
      const actual = info.width / info.height
      if (Math.abs(actual - expected) > 0.25) {
        issues.push(`aspect ratio mismatch: ${info.width}x${info.height} (expected ~${aspect})`)
      }
    }
  } catch (err) {
    issues.push(`decode error: ${err.message}`)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
  return { passed: issues.length === 0, issues }
}

/**
 * Inspect an animated clip (video buffer) for duration and decodability.
 */
export async function inspectVideo(buffer, { minDuration = 1, maxDuration = 15 } = {}) {
  const issues = []
  if (!buffer || buffer.length < MIN_VIDEO_BYTES) {
    issues.push(`file too small (${buffer ? buffer.length : 0} bytes)`)
    return { passed: false, issues }
  }
  const { writeFile, mkdtemp, rm } = await import('node:fs/promises')
  const os = await import('node:os')
  const path = await import('node:path')
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pp-qc-'))
  const file = path.join(dir, 'clip.mp4')
  try {
    await writeFile(file, buffer)
    const info = await probeMedia(file)
    if (!info || !info.hasVideo) {
      issues.push('video could not be decoded')
    } else {
      if (info.duration === null) issues.push('could not read duration')
      else if (info.duration < minDuration) issues.push(`too short (${info.duration.toFixed(1)}s)`)
      else if (info.duration > maxDuration) issues.push(`too long (${info.duration.toFixed(1)}s)`)
      if (info.width && info.height) {
        const expected = 9 / 16
        const actual = info.width / info.height
        if (Math.abs(actual - expected) > 0.25) {
          issues.push(`aspect ratio mismatch: ${info.width}x${info.height}`)
        }
      }
    }
  } catch (err) {
    issues.push(`decode error: ${err.message}`)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
  return { passed: issues.length === 0, issues }
}

/**
 * Optional LLM-based quality description. When GEMINI_API_KEY is available,
 * asks Gemini to describe the image and flags obvious problems (distorted
 * faces, extra fingers, text in image). This is advisory — it cannot truly
 * "see" but can catch gross prompt failures when the model returns garbage.
 */
export async function llmSanityCheck(buffer, mimeType, sceneDescription) {
  const key = process.env.GEMINI_API_KEY
  if (!key) return { passed: true, note: 'no LLM key, skipping semantic check' }

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { text: 'Describe this image in one sentence. Focus on: is there a clear main character? Is the face normal or distorted? Are there extra fingers, broken limbs, or text/watermark visible? Answer briefly.' },
            { inlineData: { mimeType: mimeType || 'image/jpeg', data: buffer.toString('base64') } },
          ],
        }],
        generationConfig: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return { passed: true, note: `LLM check skipped (${res.status})` }
    const data = await res.json().catch(() => ({}))
    const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '')
    const lower = text.toLowerCase()
    const redFlags = ['distorted', 'extra finger', 'broken', 'watermark', 'text visible', 'no character', 'blurry']
    const flagged = redFlags.filter((flag) => lower.includes(flag))
    return {
      passed: flagged.length === 0,
      note: text.slice(0, 200),
      flags: flagged,
    }
  } catch {
    return { passed: true, note: 'LLM check failed, skipping' }
  }
}

/**
 * Quality threshold: how many consecutive failures before giving up on a scene.
 */
export const MAX_REGENERATE_ATTEMPTS = 3

export { MIN_IMAGE_BYTES, MIN_VIDEO_BYTES }
