import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import ffmpegStatic from 'ffmpeg-static'
import { pcmToWav, probeDuration, renderVideo } from '../server/agent/renderer.js'

function tone(seconds, frequency) {
  const rate = 24000
  const samples = Math.floor(rate * seconds)
  const pcm = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) {
    const fade = Math.min(1, i / 400, (samples - i) / 400)
    pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * frequency * i) / rate) * 9000 * fade), i * 2)
  }
  return pcmToWav(pcm)
}

function runFfmpeg(args, { allowFail = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegStatic, args, { windowsHide: true })
    let err = ''
    child.stderr.on('data', (chunk) => { err += chunk.toString() })
    child.on('close', (code) => (code === 0 || allowFail ? resolve(err) : reject(new Error(err.slice(-800)))))
    child.on('error', reject)
  })
}

async function probe(filePath) {
  const err = await runFfmpeg(['-hide_banner', '-i', filePath], { allowFail: true })
  const dim = err.match(/Video:.*?(\d{2,5})x(\d{2,5})/)
  const dur = err.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/)
  const hasAudio = /Audio:/.test(err)
  return {
    width: dim ? Number(dim[1]) : null,
    height: dim ? Number(dim[2]) : null,
    duration: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null,
    hasAudio,
  }
}

async function makeContactSheet(videoPath, outPath, scenes) {
  // Extract one frame per scene evenly spaced.
  const filters = []
  for (let i = 0; i < scenes; i++) {
    const t = Math.max(0.2, (i * 2) + 0.5)
    filters.push(`fps=1,trim=start=${t}:duration=0.05,setpts=PTS-STARTPTS,scale=270:-1[v${i}]`)
  }
  // Simple fallback: single thumbnail grid from whole video
  await runFfmpeg([
    '-hide_banner', '-y', '-i', videoPath,
    '-vf', `fps=1/2,scale=360:-1,tile=3x2`,
    '-frames:v', '1', outPath,
  ]).catch(async () => {
    // fallback: first frame only
    await runFfmpeg(['-hide_banner', '-y', '-i', videoPath, '-frames:v', '1', outPath])
  })
  return outPath
}

const root = await mkdtemp(path.join(os.tmpdir(), 'postpilot-test-render-'))
const photoPath = path.join(root, 'photo.jpg')
await runFfmpeg(['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=900x1200:d=1', '-frames:v', '1', '-q:v', '2', photoPath])
const photo = await readFile(photoPath)

const scenes = [
  { narration: 'Hook: AI video banane ka naya tareeka', onScreen: 'AI video hook', image: photo, credit: '', audio: tone(2.2, 440) },
  { narration: 'Scene two: original AI visuals with motion', onScreen: 'Original visuals', image: photo, credit: '', audio: tone(2.4, 523.25) },
  { narration: 'Scene three: final call to action', onScreen: 'Call to action', image: photo, credit: '', audio: tone(2.0, 659.25) },
]

const workDir = path.join(root, 'preview')
await mkdir(workDir, { recursive: true })
const started = Date.now()
const output = await renderVideo({
  scenes,
  workDir,
  style: 'bold',
  aspect: '9:16',
  music: 'none',
  transition: 'fade',
  captionStyle: 'bold',
  watermark: '',
  motion: 'zoom',
})
const info = await stat(output.outputPath)
const meta = await probe(output.outputPath)
const contactSheet = path.join(root, 'contact-sheet.jpg')
await makeContactSheet(output.outputPath, contactSheet, scenes.length)

const report = {
  mode: 'preview-only-mock-pipeline',
  topic: 'AI video banane ka naya tareeka (15s preview mock)',
  providersPerScene: scenes.map(() => 'ffmpeg-still (mock, no API key used)'),
  finalDurationSeconds: Number((meta.duration || output.duration || 0).toFixed(2)),
  resolution: meta.width && meta.height ? `${meta.width}x${meta.height}` : 'unknown',
  hasAudio: meta.hasAudio,
  fileSizeBytes: info.size,
  fileSizeKB: Math.round(info.size / 1024),
  contactSheetPath: contactSheet,
  outputPath: output.outputPath,
  renderMs: Date.now() - started,
  note: 'No external API keys used. For real AI video generation set GEMINI_API_KEY (script/TTS and Veo if enabled) and/or RUNWAYML_API_SECRET/LUMA_API_KEY/KLINGAI_API_KEY. For real Auto Pilot preview run also configure YouTube OAuth + PB auth; without keys this mock validates renderer/QC/contact-sheet only.',
}
console.log(JSON.stringify(report, null, 2))
if (!meta.hasAudio || !meta.duration || meta.duration < 5) process.exitCode = 1
