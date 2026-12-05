import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import ffmpegStatic from 'ffmpeg-static'
import { pcmToWav, renderVideo } from '../server/agent/renderer.js'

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

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegStatic, args, { windowsHide: true })
    let err = ''
    child.stderr.on('data', (chunk) => {
      err += chunk.toString()
    })
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.slice(-800)))))
    child.on('error', reject)
  })
}

const cases = [
  { name: 'bold-9x16', style: 'bold', aspect: '9:16', music: 'auto', transition: 'cut', captionStyle: 'auto', watermark: '@botbanny' },
  { name: 'clean-1x1', style: 'clean', aspect: '1:1', music: 'chill', transition: 'fade', captionStyle: 'boxed' },
  { name: 'cinema-16x9', style: 'cinema', aspect: '16:9', music: 'cinematic', transition: 'fade', captionStyle: 'minimal' },
  { name: 'neon-9x16', style: 'neon', aspect: '9:16', music: 'upbeat', transition: 'cut', captionStyle: 'none' },
  { name: 'paper-1x1', style: 'paper', aspect: '1:1', music: 'dramatic', transition: 'auto', captionStyle: 'auto' },
]

const root = await mkdtemp(path.join(os.tmpdir(), 'postpilot-test-render-'))
const photoPath = path.join(root, 'photo.jpg')
await ffmpeg([
  '-hide_banner', '-y',
  '-f', 'lavfi', '-i', 'testsrc2=s=900x1200:d=1',
  '-frames:v', '1', '-q:v', '2', photoPath,
])
const photo = await readFile(photoPath)
const audioA = tone(1.05, 440)
const audioB = tone(1.15, 523.25)

const results = []
for (const testCase of cases) {
  const workDir = path.join(root, testCase.name)
  const started = Date.now()
  const scenes = [
    {
      narration: 'Yeh naya AI tool creators ke liye ek game changer hai',
      onScreen: 'Naya AI tool aa gaya',
      image: photo,
      credit: 'test visual',
      audio: audioA,
    },
    {
      narration: 'Ab ek video se paanch platforms par post karo bina extra editing ke',
      onScreen: 'Ek video. Paanch platforms.',
      image: null,
      credit: '',
      audio: audioB,
    },
  ]
  try {
    const output = await renderVideo({
      scenes,
      workDir,
      style: testCase.style,
      aspect: testCase.aspect,
      music: testCase.music,
      transition: testCase.transition,
      captionStyle: testCase.captionStyle,
      watermark: testCase.watermark || '',
    })
    const info = await stat(output.outputPath)
    results.push({
      name: testCase.name,
      ok: true,
      ms: Date.now() - started,
      bytes: info.size,
      duration: Number(output.duration.toFixed(2)),
      music: output.music,
    })
  } catch (err) {
    results.push({ name: testCase.name, ok: false, ms: Date.now() - started, error: err.message })
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

console.table(results)
await rm(root, { recursive: true, force: true }).catch(() => {})
if (results.some((item) => !item.ok)) process.exitCode = 1
