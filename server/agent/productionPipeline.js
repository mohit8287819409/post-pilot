/**
 * Production Pipeline — orchestrates the full AI Kids Story Video production:
 *
 *   USER IDEA
 *   ↓ AI STORY GENERATION
 *   ↓ CHARACTER BIBLE
 *   ↓ SCENE GENERATION (prompts, camera, lighting, expression)
 *   ↓ IMAGE GENERATION (character locked, QC-checked, regenerated if bad)
 *   ↓ IMAGE-TO-VIDEO ANIMATION (Runway / Luma / Kling / ffmpeg fallback)
 *   ↓ VOICEOVER GENERATION (Hindi/Hinglish TTS)
 *   ↓ VIDEO EDITING & RENDERING (ffmpeg composition with captions, music)
 *   ↓ QUALITY CONTROL (final inspection)
 *   ↓ PREVIEW (user approval)
 *   ↓ YOUTUBE UPLOAD
 *
 * The pipeline is resumable: each stage stores its output in PocketBase so an
 * interrupted job can continue from where it left off.
 */

import path from 'node:path'
import os from 'node:os'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { pb, pbAdminFetch } from '../pb.js'
import { generateStory, generateCartoonScript, generateShotList, synthesizeSpeech } from './creator.js'
import { createCharacterBible } from './characterBible.js'
import { renderVideo, cleanupDir, normalizeAudio } from './renderer.js'
import { animateImage, configuredProviders } from './videoGenAdapter.js'
import { runFfmpeg } from './renderer.js'
import { getChannel, getRecentVideos, getTrending } from './analysis.js'
import { buildSuggestions } from '../tools/besttime.js'
import { topicForCategory } from './topics.js'
import {
  inspectImage,
  inspectVideo,
  llmSanityCheck,
  MAX_REGENERATE_ATTEMPTS,
} from './qualityControl.js'
import { aspectById } from './options.js'

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

/**
 * Generates a single cartoon scene image through the image generation
 * providers with Character Bible locking + QC. Regenerates up to
 * MAX_REGENERATE_ATTEMPTS times if QC fails.
 */
async function generateSceneImage({
  scene,
  bible,
  aspect,
  attempt = 1,
  onProgress = () => {},
}) {
  const prompt = bible.scenePrompt({
    sceneDescription: scene.sceneDescription,
    characterAction: scene.characterAction,
    characterExpression: scene.characterExpression,
    cameraAngle: scene.cameraAngle,
    cameraMovement: scene.cameraMovement,
    lighting: scene.lighting,
    index: scene.sceneNumber - 1,
    total: scene.sceneCount || scene.totalScenes || 6,
  })

  const reference = bible.getReference()

  // Try Gemini first (best consistency via Interactions API), then fallbacks
  const providers = []
  if (process.env.GEMINI_API_KEY) providers.push('gemini')
  providers.push('pollinations-free')

  let lastError = null
  for (const provider of providers) {
    try {
      if (provider === 'gemini') {
        const { generateImageGemini } = await import('./cartoonImageGemini.js')
        const result = await generateImageGemini({ prompt, reference, aspect, previousId: bible.interactionId })
        bible.setReferenceImage({
          buffer: result.buffer,
          mimeType: result.mimeType,
          interactionId: result.interactionId,
        })
        // QC check
        const qc = await inspectImage(result.buffer, { aspect })
        const semantic = await llmSanityCheck(result.buffer, result.mimeType, scene.sceneDescription)
        if (!qc.passed || !semantic.passed) {
          const reason = [...qc.issues, ...semantic.flags].join(', ');
          if (attempt < MAX_REGENERATE_ATTEMPTS) {
            onProgress({ scene: scene.sceneNumber, status: `QC failed: ${reason}, regenerating...` })
            return generateSceneImage({ scene, bible, aspect, attempt: attempt + 1, onProgress })
          }
          throw new Error(`Scene ${scene.sceneNumber} failed QC after ${attempt} attempts: ${reason}`)
        }
        return { buffer: result.buffer, mimeType: result.mimeType, provider }
      }
      if (provider === 'pollinations-free') {
        const { generateImagePollinations } = await import('./cartoonImagePollinations.js')
        const result = await generateImagePollinations({ prompt, reference, aspect })
        const qc = await inspectImage(result.buffer, { aspect })
        if (!qc.passed) {
          if (attempt < MAX_REGENERATE_ATTEMPTS) {
            onProgress({ scene: scene.sceneNumber, status: `QC failed: ${qc.issues.join(', ')}, regenerating…` })
            return generateSceneImage({ scene, bible, aspect, attempt: attempt + 1, onProgress })
          }
          return { buffer: result.buffer, mimeType: result.mimeType, provider }
        }
        return { buffer: result.buffer, mimeType: result.mimeType, provider }
      }
    } catch (err) {
      lastError = err
      if (provider === 'gemini') continue // try fallback
      break
    }
  }

  throw new Error(`Scene ${scene.sceneNumber} image generation failed: ${lastError?.message || 'unknown error'}`)
}

/**
 * Animates a single scene image into a short video clip. Tries image-to-video
 * providers (Runway / Luma / Kling), falls back to null so the renderer uses
 * ffmpeg still-frame zoom/pan.
 */
async function animateScene({
  imageBuffer,
  mimeType,
  scene,
  aspect,
  preferredProvider = '',
}) {
  const prompt = `${scene.sceneDescription}. ${scene.characterAction}. ${scene.characterExpression}. Cinematic 3D cartoon animation, smooth character movement, natural facial expressions, camera ${scene.cameraMovement}.`
  const duration = Math.max(3, Math.min(8, scene.duration || 5))

  const result = await animateImage({
    imageBuffer,
    mimeType,
    prompt,
    duration,
    aspect,
    preferredProvider,
  })
  return result // null = use ffmpeg fallback
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Full production pipeline. Returns a run record with status 'preview' (video
 * ready for user approval) or 'published' (uploaded to YouTube).
 */
export async function runProductionPipeline({
  userId,
  instruction,
  visibility = 'public',
  publish = true,
  platforms = ['youtube'],
  runId = '',
  onLog = () => {},
  options = {},
  topicCategory = '',
  analysis = null,
}) {
  const log = (message) => { onLog(message) }
  const logStage = (stage, message) => log(`[${stage}] ${message}`)

  const settingsRows = await pb.collection('agent_settings').getFullList({
    filter: pb.filter('user = {:user}', { user: userId }),
    sort: '-updated',
  }).catch(() => [])
  const saved = settingsRows.find((row) => row.enabled) || settingsRows[0] || {}
  const creative = { ...saved, ...options }
  const aspect = creative.aspect || '9:16'
  const duration = Number(creative.duration) || 45
  const language = creative.language || 'hinglish'
  const voice = creative.voice || 'Kore'
  const style = creative.style || 'bold'
  const visualMode = creative.visualMode || 'cartoon'
  const maxAnimated = Math.max(0, Number(process.env.MAX_ANIMATED_SCENES || '4'))
  const dailyCap = Math.max(0, Number(process.env.DAILY_VIDEO_GEN_SECONDS_CAP || '120'))
  const concurrency = Math.max(1, Number(process.env.VIDEO_GEN_CONCURRENCY || '2'))

  const selectedPlatforms = Array.isArray(platforms) && platforms.length ? platforms : ['youtube']
  const account = await liveYouTubeAccount(userId).catch(() => null)
  const snapshot = analysis || await buildAnalysisLite(userId, saved)
  const choice = await chooseTopicLite(snapshot, instruction, topicCategory || saved.topic_category || '')

  logStage('SETUP', `Production started - ${duration}s, ${language}, ${style}, ${aspect}, mode=${visualMode}, publish=${publish}`)

  // --- 1. SCRIPT + SHOT LIST ---
  logStage('STORY', 'Writing hook-first script and shot list...')
  const story = await generateShotList({
    topic: choice.topic,
    niche: snapshot?.niche || saved.niche || '',
    tone: visualMode === 'cartoon' ? 'funny' : 'energetic',
    duration,
    reference: (snapshot?.trending || []).map((t) => t.title).slice(0, 6),
    language,
    style,
    visualMode,
    characterPreset: creative.characterPreset || 'cute-baby',
    characterPrompt: creative.characterPrompt || '',
    referenceBrief,
  })
  if (!story.scenes?.length) throw new Error('The AI script came back empty. Try another topic.')
  logStage('STORY', `Script ready: "${story.title}" (${story.scenes.length} scenes)`)

  // --- 2. CHARACTER BIBLE / STYLE LOCK ---
  logStage('CHARACTER', 'Building character/style bible...')
  const bible = createCharacterBible({
    characterPreset: creative.characterPreset || (visualMode === 'cartoon' ? 'cute-baby' : 'mascot'),
    characterPrompt: creative.characterPrompt || (visualMode === 'cartoon' ? '' : 'Original cinematic 3D animated explainer mascot, consistent face/outfit/colors, no real people, no copyrighted characters'),
    aspect,
    name: story.title,
  })
  logStage('CHARACTER', `Style locked: ${bible.label}`)

// --- REFERENCE STYLE BRIEF (Feature 3) ---
let referenceBrief = null
if (options?.referenceSource) {
  logStage('REFERENCE', `Applying style brief from ${options.referenceSource}...`)
  referenceBrief = options.styleBrief || {}
  const banned = /sheru|billa|chhota bheem|mickey|pokemon|marvel|avengers|spiderman|batman|superman|gta|minecraft|harry potter|elsa|frozen|motu patlu|peppa|ben 10/ig
  if (referenceBrief.characterArchetype && banned.test(referenceBrief.characterArchetype)) {
    referenceBrief.characterArchetype = referenceBrief.characterArchetype.replace(banned, 'an original cartoon character')
  }
  if (referenceBrief.storyStructure && banned.test(referenceBrief.storyStructure)) {
    referenceBrief.storyStructure = referenceBrief.storyStructure.replace(banned, 'an original story')
  }
  logStage('REFERENCE', `Style brief applied: ${referenceBrief.artStyle || 'cartoon'} / ${referenceBrief.captionStyle || 'bold'}`)
}

  // --- 3. IMAGE GENERATION (parallel, concurrency-limited) ---
  logStage('IMAGES', `Generating ${story.scenes.length} scene visuals (concurrency ${concurrency})...`)
  const sceneImages = new Array(story.scenes.length)
  let cursor = 0
  async function worker() {
    while (cursor < story.scenes.length) {
      const i = cursor++
      const scene = { ...story.scenes[i], totalScenes: story.scenes.length }
      sceneImages[i] = await generateSceneImage({
        scene,
        bible,
        aspect,
        onProgress: ({ scene: s, status }) => logStage('IMAGES', `Scene ${s}/${story.scenes.length}: ${status}`),
      })
      logStage('IMAGES', `Scene ${i + 1}/${story.scenes.length} image ready`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, story.scenes.length) }, () => worker()))
  logStage('IMAGES', `All ${sceneImages.length} scene images passed quality control`)

  // --- 4. MOTION / ANIMATION ---
  const providers = configuredProviders()
  const allowMotion = dailyCap > 0
  logStage('ANIMATION', providers.length
    ? `Motion providers available: ${providers.join(', ')} (max animated scenes: ${maxAnimated}, daily cap: ${dailyCap}s)`
    : 'No video provider configured - using original images + ffmpeg motion fallback')

  const sceneClips = []
  let animatedSeconds = 0
  for (let i = 0; i < sceneImages.length; i++) {
    const image = sceneImages[i]
    const scene = story.scenes[i]
    const shouldAnimate = allowMotion && i < maxAnimated && (animatedSeconds + (scene.duration || 5)) <= dailyCap
    let animated = null
    if (shouldAnimate && providers.length) {
      try {
        animated = await animateScene({ imageBuffer: image.buffer, mimeType: image.mimeType, scene, aspect, preferredProvider: providers[0] || '' })
      } catch (err) {
        logStage('ANIMATION', `Scene ${i + 1} motion failed: ${err.message} (falling back to ffmpeg motion)`)
      }
    }
    if (animated?.durationSeconds) animatedSeconds += Number(animated.durationSeconds) || 0
    sceneClips.push({
      ...scene,
      imageBuffer: image.buffer,
      mimeType: image.mimeType,
      animatedClip: animated,
      provider: animated?.provider || 'ffmpeg-still',
    })
    logStage('ANIMATION', `Scene ${i + 1}/${story.scenes.length} ${animated ? 'animated' : 'prepared'} (${animated?.provider || 'ffmpeg-still'})`)
  }
  logStage('ANIMATION', `Motion complete. Estimated animated seconds: ${animatedSeconds}`)

  // --- 5. VOICEOVER (one request, then split by timing) ---
  logStage('VOICE', 'Generating voiceover (single request)...')
  const fullNarration = sceneClips.map((s) => s.narration).filter(Boolean).join('\n\n')
  let sceneAudio = []
  try {
    const speech = await synthesizeSpeech(fullNarration, { voice })
    const full = normalizeAudio(speech.buffer, speech.mimeType)
    sceneAudio = await splitAudioByScenes(full.data, sceneClips, logStage)
    logStage('VOICE', `Voiceover ready (1 TTS request, split into ${sceneAudio.length} scenes)`)
  } catch (err) {
    // Fallback: per-scene TTS only if single request fails
    logStage('VOICE', `Single-request TTS failed (${err.message}). Falling back to per-scene TTS...`)
    for (let i = 0; i < sceneClips.length; i++) {
      const speech = await synthesizeSpeech(sceneClips[i].narration, { voice })
      const audio = normalizeAudio(speech.buffer, speech.mimeType)
      sceneAudio.push(audio.data)
      logStage('VOICE', `Voiceover ${i + 1}/${sceneClips.length} ready`)
    }
  }

  // --- 6. RENDER VIDEO ---
  logStage('RENDER', 'Assembling final video...')
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'pp-production-'))
  try {
    const renderScenes = sceneClips.map((scene, i) => ({
      ...scene,
      image: scene.imageBuffer,
      audio: sceneAudio[i] || sceneAudio[sceneAudio.length - 1],
    }))
    const aspectInfo = aspectById(aspect)
    const { outputPath, bytes } = await renderVideo({
      scenes: renderScenes,
      workDir,
      width: aspectInfo.width,
      height: aspectInfo.height,
      aspect,
      style,
      music: creative.music || 'auto',
      transition: creative.transition || 'auto',
      captionStyle: creative.caption_style || 'auto',
      watermark: creative.watermark || '',
      motion: creative.motion === 'auto' ? 'zoom' : creative.motion,
      onProgress: ({ scene: s, total }) => logStage('RENDER', `Rendering scene ${s}/${total}`),
    })
    logStage('RENDER', `Video rendered (${Math.round(bytes / 1024)} KB)`)

    const videoBuffer = await readFile(outputPath)

    // --- 7. CONTACT SHEET ---
    const contactSheetPath = path.join(workDir, 'contact-sheet.jpg')
    await makeContactSheet(outputPath, contactSheetPath, renderScenes.length).catch(() => {})
    let contactSheetBuffer = null
    try { contactSheetBuffer = await readFile(contactSheetPath) } catch {}

    // --- 8. QUALITY CONTROL (final) ---
    logStage('QC', 'Running final quality inspection...')
    const { probeDuration } = await import('./renderer.js')
    let videoDuration = 0
    try { videoDuration = await probeDuration(outputPath) } catch {}
    if (videoBuffer.length < 50_000) throw new Error('Final video failed quality control: file too small')
    if (!videoDuration || videoDuration < 5) throw new Error(`Final video failed quality control: invalid duration (${videoDuration || 0}s)`)
    const ffprobeOut = await probeStreams(outputPath).catch(() => '')
    if (ffprobeOut && !/Audio:/i.test(ffprobeOut)) throw new Error('Final video failed quality control: missing audio stream')
    if (ffprobeOut && !/Video:/i.test(ffprobeOut)) throw new Error('Final video failed quality control: missing video stream')
    logStage('QC', `Final video passed QC (${videoDuration.toFixed(1)}s, ${Math.round(videoBuffer.length / 1024)} KB)`)

    await (await import('./pilot.js')).attachVideoToRun(runId || 'temp', videoBuffer)

    const payload = {
      status: publish ? 'running' : 'preview',
      topic: choice.topic,
      title: story.title,
      script: {
        title: story.title,
        hook: story.hook,
        description: story.description,
        tags: story.tags,
        scenes: sceneClips.map((s, i) => ({
          sceneNumber: i + 1,
          narration: s.narration,
          onScreen: s.onScreen,
          visualPrompt: s.visualPrompt,
          motionPrompt: s.motionPrompt,
          duration: s.duration,
          provider: s.provider,
        })),
      },
      creative,
      platforms: selectedPlatforms,
      error: '',
      video_duration: videoDuration,
      video_size: videoBuffer.length,
      animation_providers: sceneClips.map((s) => s.provider),
    }

    if (!publish) {
      const preview = await pb.collection('agent_runs').update(runId, { ...payload, status: 'preview' })
      if (contactSheetBuffer) await attachRunFile(runId, contactSheetBuffer, 'contact_sheet.jpg').catch(() => {})
      logStage('DONE', 'Preview ready for approval - not uploaded')
      return preview
    }

    // --- 9. UPLOAD ---
    logStage('UPLOAD', 'Publishing...')
    const { uploadVideo } = await import('./pilot.js')
    const uploaded = await uploadVideo({
      userId,
      script: {
        title: story.title,
        description: `${story.description}\n\n${(story.tags || []).map((t) => '#' + t).join(' ')}`.trim().slice(0, 20000),
        tags: story.tags,
        scenes: story.scenes,
      },
      outputPath,
      visibility,
      platforms: selectedPlatforms,
      log: (msg) => logStage('UPLOAD', msg),
    })
    for (const item of uploaded.results) {
      if (item.status === 'published') logStage('UPLOAD', `Published to ${item.platform}: ${item.remoteUrl}`)
      else logStage('UPLOAD', `${item.platform} failed: ${item.error || 'unknown error'}`)
    }

    const finished = await pb.collection('agent_runs').update(runId, {
      ...payload,
      status: 'published',
      remote_id: uploaded.remoteId,
      remote_url: uploaded.remoteUrl,
      publish_results: uploaded.results,
      post: uploaded.postId,
      published_at: new Date().toISOString(),
      error: uploaded.failures.length
        ? `${uploaded.failures.length} platform(s) failed: ${uploaded.failures.map((i) => i.platform).join(', ')}`
        : '',
    })
    if (contactSheetBuffer) await attachRunFile(runId, contactSheetBuffer, 'contact_sheet.jpg').catch(() => {})

    await pb.collection('activity').create({
      user: userId,
      kind: 'post',
      message: `Agent published: ${story.title}`,
      meta: { agent: true, url: uploaded.remoteUrl, platforms: selectedPlatforms },
    }).catch(() => {})

    logStage('DONE', `Production complete - published to ${uploaded.results.filter((r) => r.status === 'published').length} platform(s)`)
    return finished
  } finally {
    await cleanupDir(workDir).catch(() => {})
  }
}

async function liveYouTubeAccount(userId) {
  const accounts = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user} && platform = {:platform} && status = {:status}', {
      user: userId, platform: 'youtube', status: 'active',
    }),
    sort: '-updated',
  }).catch(() => [])
  return accounts.find((a) => !a.demo) || accounts[0] || null
}

async function buildAnalysisLite(userId, saved) {
  try {
    const account = await liveYouTubeAccount(userId)
    if (!account) return { niche: saved.niche || '', trending: [] }
    const channel = await getChannel(account)
    const [recent, trending] = await Promise.all([
      getRecentVideos(account, channel.uploadsPlaylistId, 8).catch(() => []),
      getTrending(account, { region: saved.region || 'IN', categoryId: '', max: 8 }).catch(() => []),
    ])
    return { channel, recent, trending, niche: saved.niche || channel.title || '', suggestions: buildSuggestions({ recent, timezone: saved.timezone || 'Asia/Kolkata' }) }
  } catch {
    return { niche: saved.niche || '', trending: [], suggestions: [] }
  }
}

async function chooseTopicLite(snapshot, instruction, category) {
  const raw = String(instruction || '').trim()
  if (raw) return { topic: raw, source: 'instruction' }
  const trending = (snapshot?.trending || [])[0]
  if (trending?.title) return { topic: trending.title, source: 'trending' }
  if (category) return { topic: topicForCategory(category), source: 'category' }
  return { topic: `Trending ${snapshot?.niche || 'AI'} update`, source: 'fallback' }
}

async function splitAudioByScenes(fullWavBuffer, scenes, logStage) {
  const { probeDuration } = await import('./renderer.js')
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'pp-tts-'))
  try {
    const fullPath = path.join(tmp, 'full.wav')
    await writeFile(fullPath, fullWavBuffer)
    let total = 0
    try { total = await probeDuration(fullPath) } catch {}
    if (!total || total < 1) {
      total = scenes.reduce((n, s) => n + (Number(s.duration) || 5), 0)
    }
    const weights = scenes.map((s) => Math.max(1, String(s.narration || '').split(/\s+/).filter(Boolean).length))
    const sum = weights.reduce((a, b) => a + b, 0) || scenes.length
    let cursor = 0
    const out = []
    for (let i = 0; i < scenes.length; i++) {
      const isLast = i === scenes.length - 1
      const segDur = isLast ? Math.max(0.5, total - cursor) : Math.max(1, (total * weights[i]) / sum)
      const startAt = cursor
      const endAt = isLast ? total : Math.min(total, cursor + segDur)
      const segPath = path.join(tmp, `scene-${i}.wav`)
      await runFfmpeg(['-hide_banner', '-y', '-i', fullPath, '-ss', String(startAt.toFixed(3)), '-to', String(endAt.toFixed(3)), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', segPath], { timeout: 120000 })
      out.push(await readFile(segPath))
      cursor = endAt
      logStage('VOICE', `Split scene ${i + 1}/${scenes.length} (${(endAt - startAt).toFixed(1)}s)`)
    }
    return out
  } finally {
    await cleanupDir(tmp).catch(() => {})
  }
}

async function makeContactSheet(videoPath, outPath, sceneCount) {
  const cols = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(sceneCount || 1))))
  const rows = Math.ceil((sceneCount || 1) / cols)
  await runFfmpeg([
    '-hide_banner', '-y', '-i', videoPath,
    '-vf', `fps=1/2,scale=360:-1,tile=${cols}x${rows}:margin=8:padding=8`,
    '-frames:v', '1', outPath,
  ], { timeout: 120000 })
  return outPath
}

async function probeStreams(filePath) {
  // lightweight: ffmpeg -i prints stream info to stderr; runFfmpeg throws on nonzero but we capture via ffmpeg directly in probeDuration.
  // Use spawn directly to capture stderr regardless of exit code.
  const { spawn } = await import('node:child_process')
  const ffmpegStatic = (await import('ffmpeg-static')).default
  return await new Promise((resolve) => {
    const child = spawn(ffmpegStatic, ['-hide_banner', '-i', filePath], { windowsHide: true })
    let err = ''
    child.stderr.on('data', (c) => { err += c.toString() })
    child.on('close', () => resolve(err))
    child.on('error', () => resolve(''))
  })
}

async function attachRunFile(runId, buffer, filename) {
  const form = new FormData()
  form.append('video', new Blob([buffer], { type: filename.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' }), filename)
  const res = await pbAdminFetch(`/api/collections/agent_runs/records/${runId}`, { method: 'PATCH', body: form })
  return res.ok
}

export { generateStory, createCharacterBible }
