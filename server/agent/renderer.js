import { spawn } from 'node:child_process'
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import ffmpegStatic from 'ffmpeg-static'
import { aspectById, styleById } from './options.js'

const FFMPEG = ffmpegStatic
const MUSIC_DIR = path.resolve(import.meta.dirname, '../../assets/music')
// How much a "slow zoom" enlarges the still frame over the length of a scene.
const ZOOM_AMOUNT = '0.12'

export function runFfmpeg(args, { cwd, timeout = 10 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true, cwd })
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('ffmpeg timed out'))
    }, timeout)
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stderr })
      else {
        const lines = stderr
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => /error|invalid|failed|no such|unable|filter/i.test(l))
        reject(new Error(lines.slice(-4).join(' | ') || stderr.slice(-1200) || `ffmpeg exited with ${code}`))
      }
    })
  })
}

/**
 * Gemini returns raw 16-bit PCM (audio/L16) most of the time. Wrap it in a
 * proper WAV container so ffmpeg can read it.
 */
export function pcmToWav(buffer, { rate = 24000, channels = 1, bits = 16 } = {}) {
  const header = Buffer.alloc(44)
  const byteRate = (rate * channels * bits) / 8
  const blockAlign = (channels * bits) / 8

  header.write('RIFF', 0)
  header.writeUInt32LE(36 + buffer.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(bits, 34)
  header.write('data', 36)
  header.writeUInt32LE(buffer.length, 40)

  return Buffer.concat([header, buffer])
}

export function normalizeAudio(buffer, mimeType = '') {
  const type = String(mimeType).toLowerCase()
  if (type.includes('wav') || type.includes('x-wav')) {
    return { data: buffer, extension: 'wav' }
  }
  const rate = Number(type.match(/rate=(\d+)/)?.[1] || 24000)
  const channels = type.includes('stereo') ? 2 : 1
  return { data: pcmToWav(buffer, { rate, channels }), extension: 'wav' }
}

export async function probeDuration(filePath) {
  const stderr = await new Promise((resolve) => {
    const child = spawn(FFMPEG, ['-hide_banner', '-i', filePath], { windowsHide: true })
    let out = ''
    child.stderr.on('data', (chunk) => {
      out += chunk.toString()
    })
    child.on('close', () => resolve(out))
    child.on('error', () => resolve(''))
  })
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/)
  if (!match) throw new Error('Could not read the media duration')
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

/**
 * Reads a PCM WAV duration from its header. Generated voiceovers are always
 * WAV, so this avoids spawning ffmpeg once per scene; unusual files fall back
 * to probeDuration.
 */
export function wavDuration(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) return null
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null

  let rate = 0
  let channels = 0
  let bits = 0
  let dataSize = 0

  let offset = 12
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4)
    const size = buffer.readUInt32LE(offset + 4)
    if (id === 'fmt ' && offset + 24 <= buffer.length) {
      channels = buffer.readUInt16LE(offset + 10)
      rate = buffer.readUInt32LE(offset + 12)
      bits = buffer.readUInt16LE(offset + 22)
    } else if (id === 'data') {
      dataSize = Math.min(size, buffer.length - offset - 8)
      break
    }
    offset += 8 + size + (size % 2)
  }

  if (!rate || !channels || !bits || !dataSize) return null
  return dataSize / (rate * channels * (bits / 8))
}

const PALETTES = {
  bold: [
    ['0x1b2a4a', '0xff6b6b'],
    ['0x1a0b2e', '0xff2e63'],
    ['0x3a1c71', '0xd76d77'],
    ['0x003049', '0xf77f00'],
  ],
  clean: [
    ['0xe9e4d6', '0xffd21f'],
    ['0xdce8f5', '0x2f6fe0'],
    ['0xf5e7dd', '0xe07a5f'],
    ['0xe4efe8', '0x2a9d8f'],
  ],
  cinema: [
    ['0x05060a', '0xb9822e'],
    ['0x0b1016', '0xd47a3d'],
    ['0x12100e', '0xc9a15a'],
    ['0x071013', '0x5ab0b8'],
  ],
  neon: [
    ['0x12001f', '0xff2bd6'],
    ['0x00162a', '0x00e5ff'],
    ['0x1c0029', '0xa855f7'],
    ['0x001a18', '0x22ff9a'],
  ],
  paper: [
    ['0xf3efe4', '0xe0b84f'],
    ['0xf7f2e8', '0xc98d5a'],
    ['0xefe9dc', '0x8ea88a'],
    ['0xf5efe6', '0x9a8cc7'],
  ],
}

const TEMPLATES = {
  bold: {
    photoBg: 'blur',
    frameScale: 0.92,
    frameHeight: 0.52,
    frameTop: 0.1,
    caption: 'bold',
    captionY: 0.665,
    fontScale: 0.078,
    minFont: 44,
    photoShade: 0.16,
    overlay: 'black@0.52',
    text: 'white',
    border: 4,
    borderColor: 'black@0.92',
    boxBorder: 22,
    helper: 'black@0.16',
  },
  clean: {
    photoBg: 'light',
    frameScale: 0.94,
    frameHeight: 0.53,
    frameTop: 0.075,
    caption: 'minimal',
    captionY: 0.73,
    fontScale: 0.066,
    minFont: 38,
    photoShade: 0,
    overlay: 'white@0.9',
    text: '0x1f1b12',
    border: 0,
    borderColor: 'black@0',
    boxBorder: 18,
    helper: 'black@0.08',
  },
  cinema: {
    photoBg: 'dark',
    frameScale: 0.9,
    frameHeight: 0.56,
    frameTop: 0.075,
    caption: 'bold',
    captionY: 0.785,
    fontScale: 0.068,
    minFont: 38,
    photoShade: 0.12,
    overlay: 'black@0.38',
    text: '0xfff4df',
    border: 3,
    borderColor: 'black@0.9',
    boxBorder: 18,
    helper: 'black@0.22',
    letterbox: true,
  },
  neon: {
    photoBg: 'blur',
    frameScale: 0.9,
    frameHeight: 0.54,
    frameTop: 0.085,
    caption: 'bold',
    captionY: 0.655,
    fontScale: 0.08,
    minFont: 42,
    photoShade: 0.2,
    overlay: '0x170027@0.56',
    text: 'white',
    border: 4,
    borderColor: '0xff2bd6@0.85',
    boxBorder: 20,
    helper: 'black@0.24',
    tint: 'neon',
  },
  paper: {
    photoBg: 'light',
    frameScale: 0.9,
    frameHeight: 0.54,
    frameTop: 0.08,
    caption: 'boxed',
    captionY: 0.72,
    fontScale: 0.066,
    minFont: 38,
    photoShade: 0,
    overlay: '0xfff4c2@0.92',
    text: '0x1f1b12',
    border: 0,
    borderColor: 'black@0',
    boxBorder: 20,
    helper: 'black@0.08',
  },
}

const CAPTION_PRESETS = {
  bold: { overlay: 'black@0.54', text: 'white', border: 4, borderColor: 'black@0.92', boxBorder: 22, removeBox: false },
  minimal: { overlay: 'black@0', text: 'white', border: 3, borderColor: 'black@0.8', boxBorder: 0, removeBox: true },
  boxed: { overlay: '0xffe46e@0.94', text: '0x1f1b12', border: 0, borderColor: 'black@0', boxBorder: 18, removeBox: false },
}

/**
 * Greedy word wrap. Keeps every line within `maxChars`.
 */
function wrapWords(words, maxChars, maxLines) {
  const lines = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word
    } else if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      current = word
      if (lines.length === maxLines) break
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines
}

/**
 * Picks a font size + line breaks so the caption always fits inside the frame.
 * Bold sans glyphs average ~0.55em wide, so we use that for width estimates.
 */
export function layoutCaption(text, { width, maxFont = 108, minFont = 46, maxLines = 3 } = {}) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  const words = clean.split(' ').filter(Boolean)
  if (!words.length) return { fontSize: minFont, lines: [] }

  for (let fontSize = maxFont; fontSize >= minFont; fontSize -= 2) {
    const maxChars = Math.max(6, Math.floor((width * 0.82) / (fontSize * 0.55)))
    const lines = wrapWords(words, maxChars, maxLines)
    const fits = lines.length <= maxLines && lines.every((line) => line.length <= maxChars)
    if (fits) return { fontSize, lines }
  }

  // Last resort: smallest size, hard truncate with an ellipsis.
  const maxChars = Math.max(6, Math.floor((width * 0.82) / (minFont * 0.55)))
  const lines = wrapWords(words, maxChars, maxLines).slice(0, maxLines)
  if (lines.length) {
    const last = lines[lines.length - 1]
    if (last.length > maxChars - 1) lines[lines.length - 1] = `${last.slice(0, maxChars - 1).trimEnd()}…`
  }
  return { fontSize: minFont, lines }
}

async function copyFont(dir) {
  const candidates = [
    process.env.SHORTS_FONT_FILE,
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      await copyFile(candidate, path.join(dir, 'font.ttf'))
      return true
    } catch {
      // next
    }
  }
  return false
}

async function backdropFor({ scene, style, width, height, canvasW, canvasH, workDir, index }) {
  const bgPath = path.join(workDir, `bg_${index}.jpg`)
  const hasPhoto = Boolean(scene.image && scene.image.length)
  const paletteList = PALETTES[style.id] || PALETTES.bold
  const palette = paletteList[index % paletteList.length]
  const frameW = Math.round(canvasW * style.frameScale)
  const frameH = Math.round(canvasH * style.frameHeight)
  const frameY = Math.round(canvasH * style.frameTop)

  if (!hasPhoto) {
    await runFfmpeg([
      '-hide_banner', '-y',
      '-f', 'lavfi',
      '-i', `gradients=s=${canvasW}x${canvasH}:c0=${palette[0]}:c1=${palette[1]}:x0=0:y0=0:x1=${canvasW}:y1=${canvasH}:d=2:r=30`,
      '-frames:v', '1',
      '-q:v', '2',
      bgPath,
    ], { cwd: workDir })
    return { bgPath, hasPhoto, frameY, frameH }
  }

  const photoPath = path.join(workDir, `photo_${index}.jpg`)
  await writeFile(photoPath, scene.image)

  if (style.photoBg === 'light') {
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-i', photoPath,
        '-filter_complex',
        `color=c=0xf1ecdf:s=${canvasW}x${canvasH}:d=1[bg];` +
          `[0:v]scale=${frameW}:${frameH}:force_original_aspect_ratio=increase,` +
          `crop=${frameW}:${frameH}[fg];` +
          `[bg][fg]overlay=(W-w)/2:${frameY}+(${frameH}-h)/2[out]`,
        '-map', '[out]',
        '-frames:v', '1',
        '-q:v', '2',
        bgPath,
      ],
      { cwd: workDir },
    )
  } else if (style.photoBg === 'dark') {
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-i', photoPath,
        '-filter_complex',
        `color=c=0x05060a:s=${canvasW}x${canvasH}:d=1[bg];` +
          `[0:v]scale=${frameW}:${frameH}:force_original_aspect_ratio=increase,` +
          `crop=${frameW}:${frameH}[fg];` +
          `[bg][fg]overlay=(W-w)/2:${frameY}+(${frameH}-h)/2[out]`,
        '-map', '[out]',
        '-frames:v', '1',
        '-q:v', '2',
        bgPath,
      ],
      { cwd: workDir },
    )
  } else {
    // Blurred full-bleed backdrop with the real trending image framed on top.
    // The blur runs on a quarter-size buffer and is scaled back up.
    const blurW = Math.round(canvasW / 4)
    const blurH = Math.round(canvasH / 4)
    const tint =
      style.tint === 'neon'
        ? ',colorbalance=rs=0.15:gs=-0.05:bs=0.18'
        : ''
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-i', photoPath,
        '-filter_complex',
        `[0:v]scale=${blurW}:${blurH}:force_original_aspect_ratio=increase,crop=${blurW}:${blurH},` +
          `gblur=sigma=8,eq=brightness=-0.26:saturation=1.05${tint},scale=${canvasW}:${canvasH}[bg];` +
          `[0:v]scale=${frameW}:${frameH}:force_original_aspect_ratio=increase,` +
          `crop=${frameW}:${frameH}[fg];` +
          `[bg][fg]overlay=(W-w)/2:${frameY}+(${frameH}-h)/2[out]`,
        '-map', '[out]',
        '-frames:v', '1',
        '-q:v', '2',
        bgPath,
      ],
      { cwd: workDir },
    )
  }

  return { bgPath, hasPhoto, frameY, frameH }
}

function resolveMusic(requested, styleId) {
  if (requested === 'none') return 'none'
  if (requested && requested !== 'auto') return requested
  if (styleId === 'cinema') return 'cinematic'
  if (styleId === 'neon' || styleId === 'bold') return 'upbeat'
  return 'chill'
}

async function findMusicFile(musicId) {
  for (const ext of ['mp3', 'm4a', 'wav', 'ogg']) {
    const file = path.join(MUSIC_DIR, `${musicId}.${ext}`)
    try {
      const info = await stat(file)
      if (info.isFile() && info.size > 1000) return file
    } catch {
      // try the next extension
    }
  }
  return null
}

const MUSIC_PRESETS = {
  chill: { notes: [220, 277.18, 329.63], tremolo: 0.45, volume: 1.1, lowpass: 1200, echo: false },
  cinematic: { notes: [146.83, 174.61, 220], tremolo: 0.22, volume: 1.15, lowpass: 1000, echo: true },
  upbeat: { notes: [261.63, 329.63, 392], tremolo: 2.2, volume: 0.9, lowpass: 1800, echo: false },
  dramatic: { notes: [130.81, 155.56, 196], tremolo: 1.1, volume: 1.2, lowpass: 900, echo: true },
}

async function makeMusicBed({ workDir, musicId, duration }) {
  const custom = await findMusicFile(musicId)
  const output = path.join(workDir, 'music.wav')
  if (custom) {
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-stream_loop', '-1', '-i', custom,
        '-t', String(duration + 0.5),
        '-af', `volume=0.34,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, duration - 2).toFixed(2)}:d=2`,
        '-c:a', 'pcm_s16le',
        output,
      ],
      { cwd: workDir },
    )
    return output
  }

  const preset = MUSIC_PRESETS[musicId] || MUSIC_PRESETS.chill
  const inputs = []
  for (const note of preset.notes) {
    inputs.push('-f', 'lavfi', '-i', `sine=frequency=${note}:sample_rate=44100:duration=${(duration + 0.5).toFixed(2)}`)
  }
  const labels = preset.notes.map((_, i) => `[${i}:a]`).join('')
  const chain = [
    `${labels}amix=inputs=${preset.notes.length}:normalize=1`,
    `tremolo=f=${preset.tremolo}:d=0.48`,
    `lowpass=f=${preset.lowpass}`,
    'highpass=f=70',
    `volume=${preset.volume}`,
    preset.echo ? 'aecho=0.8:0.7:80|160:0.18|0.08' : null,
    'afade=t=in:st=0:d=1.2',
    `afade=t=out:st=${Math.max(0, duration - 2).toFixed(2)}:d=2`,
  ]
    .filter(Boolean)
    .join(',')
  // The output pad must follow the last filter without a comma, otherwise
  // ffmpeg parses an empty filter before the label.
  const filter = `${chain}[a]`

  await runFfmpeg(
    [
      '-hide_banner', '-y',
      ...inputs,
      '-filter_complex', filter,
      '-map', '[a]',
      '-c:a', 'pcm_s16le',
      '-t', String(duration + 0.5),
      output,
    ],
    { cwd: workDir },
  )
  return output
}

/**
 * Builds a vertical / square / widescreen short from generated scenes. Each
 * scene is a photo composition with captions and narration. The final pass adds
 * a music bed and keeps the video stream untouched for speed.
 */
export async function renderVideo({
  scenes,
  workDir,
  width,
  height,
  style = 'bold',
  music = 'auto',
  transition = 'auto',
  captionStyle = 'auto',
  aspect = '9:16',
  watermark = '',
  motion = 'auto',
  onProgress = () => {},
}) {
  await mkdir(workDir, { recursive: true })
  await copyFont(workDir)

  const aspectInfo = aspectById(aspect)
  const W = width || aspectInfo.width
  const H = height || aspectInfo.height
  const look = styleById(style)
  const template = { ...(TEMPLATES[look.id] || TEMPLATES.bold), id: look.id }
  const explicitCaption = captionStyle && captionStyle !== 'auto'
  const captionKind = explicitCaption ? captionStyle : template.caption
  const baseCaptionPreset =
    captionKind === 'none' ? null : CAPTION_PRESETS[captionKind] || CAPTION_PRESETS.bold
  const captionPreset =
    baseCaptionPreset && !explicitCaption
      ? {
          ...baseCaptionPreset,
          overlay: template.overlay,
          text: template.text,
          border: template.border,
          borderColor: template.borderColor,
          boxBorder: template.boxBorder,
        }
      : baseCaptionPreset
  const transitionKind =
    transition === 'fade' || transition === 'cut'
      ? transition
      : look.id === 'bold' || look.id === 'neon'
        ? 'cut'
        : 'fade'
  const fadeDuration = transitionKind === 'fade' ? 0.18 : 0

  // Camera movement on the still frame. `auto` keeps the classic horizontal
  // pan; cartoon videos look better with a slow zoom in.
  const motionKind =
    motion === 'zoom' || motion === 'pan' || motion === 'none' ? motion : 'pan'

  // Scenes are consumed one at a time. `audio` may be a promise, so a scene
  // starts rendering the moment its voiceover arrives while later scenes are
  // still being synthesised.
  const segmentFiles = []
  let totalDuration = 0

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i]
    const audioPath = path.join(workDir, `scene_${i}.wav`)
    const audio = await scene.audio
    await writeFile(audioPath, audio)
    const duration = wavDuration(audio) ?? (await probeDuration(audioPath))
    const clipDuration = duration + 0.35
    totalDuration += clipDuration

    const canvasW = Math.round(W * 1.08)
    const canvasH = Math.round(H * 1.08)
    const { bgPath, hasPhoto, frameY, frameH } = await backdropFor({
      scene,
      style: template,
      width: W,
      height: H,
      canvasW,
      canvasH,
      workDir,
      index: i,
    })

    const caption = captionPreset
      ? layoutCaption(scene.onScreen || scene.narration, {
          width: W,
          maxFont: Math.max(38, Math.round(Math.min(W, H) * template.fontScale)),
          minFont: template.minFont,
          maxLines: 3,
        })
      : { lines: [], fontSize: 0 }
    const captionPath = path.join(workDir, `caption_${i}.txt`)
    if (caption.lines.length) await writeFile(captionPath, caption.lines.join('\n'), 'utf8')

    let creditFilter = null
    if (hasPhoto && scene.credit) {
      const creditPath = path.join(workDir, `credit_${i}.txt`)
      await writeFile(creditPath, `Visual: ${String(scene.credit).slice(0, 60)}`, 'utf8')
      creditFilter =
        `drawtext=fontfile=font.ttf:textfile=${path.basename(creditPath)}:expansion=none:reload=0:` +
        `fontcolor=white@0.62:fontsize=${Math.max(20, Math.round(H * 0.014))}:` +
        `box=1:boxcolor=black@0.4:boxborderw=7:x=32:y=h-${Math.max(38, Math.round(H * 0.034))}`
    }

    const watermarkPath = path.join(workDir, `brand_${i}.txt`)
    let watermarkFilter = null
    if (watermark) {
      await writeFile(watermarkPath, watermark, 'utf8')
      watermarkFilter =
        `drawtext=fontfile=font.ttf:textfile=${path.basename(watermarkPath)}:expansion=none:reload=0:` +
        `fontcolor=white@0.78:fontsize=${Math.max(22, Math.round(H * 0.022))}:` +
        `box=1:boxcolor=black@0.28:boxborderw=8:x=32:y=${Math.max(24, Math.round(H * 0.025))}`
    }

    const panSpan = Math.max(0.001, duration)
    const panX =
      i % 2 === 0
        ? `(in_w-out_w)*min(t/${panSpan},1)`
        : `(in_w-out_w)*(1-min(t/${panSpan},1))`
    // The still frame is rendered 8% larger than the canvas, so a crop can
    // travel a little without exposing the edges.
    const motionFilter =
      motionKind === 'zoom'
        ? `scale=w='iw*(1+${ZOOM_AMOUNT}*t/${panSpan})':h='ih*(1+${ZOOM_AMOUNT}*t/${panSpan})':eval=frame,` +
          `crop=${W}:${H}:x='(iw-out_w)/2':y='(ih-out_h)/2'`
        : motionKind === 'none'
          ? `crop=${W}:${H}:x='(in_w-out_w)/2':y='(in_h-out_h)/2'`
          : `crop=${W}:${H}:x='${panX}':y='(in_h-out_h)/2'`
    const overlay = captionPreset
      ? captionPreset.overlay
      : template.overlay
    const textColor = captionPreset
      ? captionPreset.text
      : template.text
    const borderWidth = captionPreset
      ? captionPreset.border
      : template.border
    const borderColor = captionPreset
      ? captionPreset.borderColor
      : template.borderColor
    const boxBorder = captionPreset
      ? captionPreset.boxBorder
      : template.boxBorder
    const removeBox = captionPreset ? captionPreset.removeBox : false
    const captionY = Math.round(H * template.captionY)

    const filters = [
      motionFilter,
      hasPhoto && template.photoShade
        ? `drawbox=x=0:y=ih*${template.captionY - 0.02}:w=iw:h=ih*${1 - template.captionY + 0.02}:color=black@${template.photoShade}:t=fill`
        : null,
      template.letterbox ? `drawbox=x=0:y=0:w=iw:h=ih*0.065:color=black@0.92:t=fill` : null,
      template.letterbox
        ? `drawbox=x=0:y=ih*0.865:w=iw:h=ih*0.135:color=black@0.92:t=fill`
        : null,
      caption.lines.length
        ? `drawtext=fontfile=font.ttf:textfile=${path.basename(captionPath)}:expansion=none:reload=0:` +
          `fontcolor=${textColor}:fontsize=${caption.fontSize}:borderw=${borderWidth}:` +
          `bordercolor=${borderColor}:` +
          (removeBox
            ? 'box=0:'
            : `box=1:boxcolor=${overlay}:boxborderw=${boxBorder}:`) +
          `line_spacing=${Math.round(caption.fontSize / 3)}:text_align=center:` +
          `x=(w-text_w)/2:y=${captionY}`
        : null,
      creditFilter,
      watermarkFilter,
      fadeDuration ? `fade=t=in:st=0:d=${fadeDuration}` : null,
      fadeDuration
        ? `fade=t=out:st=${Math.max(0, clipDuration - fadeDuration).toFixed(2)}:d=${fadeDuration}`
        : null,
      'setsar=1',
    ].filter(Boolean)

    const segmentPath = path.join(workDir, `segment_${i}.mp4`)
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-loop', '1', '-i', bgPath,
        '-i', audioPath,
        '-t', String(clipDuration),
        '-vf', filters.join(','),
        '-af', 'apad=pad_dur=0.35',
        '-r', '30',
        '-c:v', 'libx264', '-preset', 'superfast', '-crf', '21', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart',
        segmentPath,
      ],
      { cwd: workDir },
    )
    segmentFiles.push(segmentPath)
    onProgress({ scene: i + 1, total: scenes.length })
  }

  const listPath = path.join(workDir, 'segments.txt')
  await writeFile(
    listPath,
    segmentFiles.map((file) => `file '${file.replace(/\\/g, '/').replace(/'/g, "\\'")}'`).join('\n'),
    'utf8',
  )

  const outputPath = path.join(workDir, 'final.mp4')
  const musicId = resolveMusic(music, look.id)
  if (musicId === 'none') {
    await runFfmpeg(
      ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', 'segments.txt', '-c', 'copy', outputPath],
      { cwd: workDir },
    )
  } else {
    const musicPath = await makeMusicBed({ workDir, musicId, duration: totalDuration })
    await runFfmpeg(
      [
        '-hide_banner', '-y',
        '-f', 'concat', '-safe', '0', '-i', 'segments.txt',
        '-i', musicPath,
        '-filter_complex',
        `[0:a]aresample=44100[voice];` +
          `[1:a]volume=0.26[bed];` +
          `[voice][bed]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]`,
        '-map', '0:v',
        '-map', '[a]',
        '-t', String(totalDuration.toFixed(2)),
        '-c:v', 'copy',
        '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart',
        outputPath,
      ],
      { cwd: workDir },
    )
  }

  return { outputPath, bytes: (await readFile(outputPath)).length, duration: totalDuration, music: musicId }
}

export async function cleanupDir(dir) {
  await rm(dir, { recursive: true, force: true }).catch(() => {})
}
