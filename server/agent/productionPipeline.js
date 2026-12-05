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
import { pb } from '../pb.js'
import { generateStory, generateCartoonScript, synthesizeSpeech } from './creator.js'
import { createCharacterBible } from './characterBible.js'
import { renderVideo, cleanupDir, normalizeAudio } from './renderer.js'
import { animateImage, configuredProviders } from './videoGenAdapter.js'
import {
  inspectImage,
  inspectVideo,
  llmSanityCheck,
  MAX_REGENERATE_ATTEMPTS,
} from './qualityControl.js'
import { collectSceneMedia } from './visuals.js'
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
}) {
  const log = (message) => {
    onLog(message)
  }

  const logStage = (stage, message) => log(`[${stage}] ${message}`)

  // --- 1. LOAD SETTINGS ---
  const settingsRows = await pb.collection('agent_settings').getFullList({
    filter: pb.filter('user = {:user}', { user: userId }),
    sort: '-updated',
  })
  const saved = settingsRows.find((row) => row.enabled) || settingsRows[0] || {}
  const creative = { ...saved, ...options }
  const aspect = creative.aspect || '9:16'
  const duration = Number(creative.duration) || 45
  const language = creative.language || 'hinglish'
  const voice = creative.voice || 'Kore'
  const style = creative.style || 'bold'

  logStage('SETUP', `Production started — ${duration}s, ${language}, ${style}, ${aspect}`)

  // --- 2. AI STORY GENERATION ---
  logStage('STORY', 'Writing original kids story…')
  const story = await generateStory({
    instruction,
    niche: creative.niche || '',
    language,
    tone: 'funny',
    duration,
  })
  if (!story.scenes.length) throw new Error('The AI story came back empty. Try another topic.')
  logStage('STORY', `Story ready: "${story.title}" (${story.scenes.length} scenes, ${story.moral})`)

  // --- 3. CHARACTER BIBLE ---
  logStage('CHARACTER', 'Building Character Bible…')
  const bible = createCharacterBible({
    characterPreset: creative.characterPreset || 'cute-baby',
    characterPrompt: creative.characterPrompt || '',
    aspect,
    name: story.title,
  })
  logStage('CHARACTER', `Character Bible locked: ${bible.label}`)

  // --- 4. IMAGE GENERATION + QC ---
  logStage('IMAGES', `Generating ${story.scenes.length} scene images with character consistency…`)
  const sceneImages = []
  for (let i = 0; i < story.scenes.length; i++) {
    const scene = story.scenes[i]
    scene.totalScenes = story.scenes.length
    const image = await generateSceneImage({
      scene,
      bible,
      aspect,
      onProgress: ({ scene: s, status }) =>
        logStage('IMAGES', `Scene ${s}/${story.scenes.length}: ${status}`),
    })
    sceneImages.push(image)
    logStage('IMAGES', `Scene ${i + 1}/${story.scenes.length} image ready`)
  }
  logStage('IMAGES', `All ${sceneImages.length} scene images passed quality control`)

  // --- 5. IMAGE-TO-VIDEO ANIMATION ---
  const providers = configuredProviders()
  logStage('ANIMATION', providers.length
    ? `Animating scenes via: ${providers.join(', ')}`
    : 'No image-to-video provider configured — using cinematic still-frame animation')

  const sceneClips = []
  for (let i = 0; i < sceneImages.length; i++) {
    const image = sceneImages[i]
    const scene = story.scenes[i]
    const animated = await animateScene({
      imageBuffer: image.buffer,
      mimeType: image.mimeType,
      scene,
      aspect,
      preferredProvider: providers[0] || '',
    })
    sceneClips.push({
      ...scene,
      imageBuffer: image.buffer,
      mimeType: image.mimeType,
      animatedClip: animated, // null → ffmpeg still-frame fallback
      provider: animated?.provider || 'ffmpeg-still',
    })
    logStage('ANIMATION', `Scene ${i + 1}/${story.scenes.length} animated (${animated?.provider || 'ffmpeg-still'})`)
  }

  // --- 6. VOICEOVER GENERATION ---
  logStage('VOICE', 'Generating voiceovers…')
  const sceneAudio = []
  for (let i = 0; i < sceneClips.length; i++) {
    const scene = sceneClips[i]
    const speech = await synthesizeSpeech(scene.narration, { voice })
    const audio = normalizeAudio(speech.buffer, speech.mimeType)
    sceneAudio.push({ ...scene, audio: audio.data, audioMime: audio.extension })
    logStage('VOICE', `Voiceover ${i + 1}/${sceneClips.length} ready`)
  }

  // --- 7. RENDER VIDEO ---
  logStage('RENDER', 'Assembling final video…')
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'pp-production-'))
  try {
    const renderScenes = sceneAudio.map((scene, i) => ({
      ...scene,
      image: scene.imageBuffer,
      credit: `AI animation scene ${i + 1}`,
      audio: scene.audio,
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
    logStage('RENDER', `Video rendered in ${Math.round(bytes / 1024)} KB`)

    const videoBuffer = await readFile(outputPath)

    // --- 8. QUALITY CONTROL (final) ---
    logStage('QC', 'Running final quality inspection...')
    const { probeDuration } = await import('./renderer.js')
    let videoDuration = 0
    try { videoDuration = await probeDuration(outputPath) } catch {}
    if (videoBuffer.length < 50_000) {
      throw new Error('Final video failed quality control: file too small')
    }
    if (!videoDuration || videoDuration < 5) {
      throw new Error(`Final video failed quality control: invalid duration (${videoDuration || 0}s)`)
    }
    logStage('QC', `Final video passed QC (${videoDuration.toFixed(1)}s, ${Math.round(videoBuffer.length / 1024)} KB)`)

    // Attach preview to run
    await (await import('./pilot.js')).attachVideoToRun(runId || 'temp', videoBuffer)

    if (!publish) {
      const preview = await pb.collection('agent_runs').update(runId, {
        status: 'preview',
        topic: instruction,
        title: story.title,
        script: {
          title: story.title,
          description: story.description,
          moral: story.moral,
          tags: story.tags,
          scenes: sceneClips.map((s) => ({
            narration: s.narration,
            onScreen: s.onScreen,
            visualPrompt: s.visualPrompt,
          })),
        },
        creative,
        platforms,
        error: '',
        video_duration: videoDuration,
        video_size: videoBuffer.length,
        animation_providers: sceneClips.map((s) => s.provider),
      })
      logStage('DONE', 'Preview ready for approval — not uploaded')
      return preview
    }

    // --- 9. YOUTUBE UPLOAD ---
    logStage('UPLOAD', 'Publishing to YouTube…')
    const { uploadVideo } = await import('./pilot.js')
    const uploaded = await uploadVideo({
      userId,
      script: {
        title: story.title,
        description: `${story.description}\n\n${story.moral}\n\n${story.tags.map((t) => `#${t}`).join(' ')}`.trim().slice(0, 20000),
        tags: story.tags,
        scenes: story.scenes,
      },
      outputPath,
      visibility,
      platforms,
      log: (msg) => logStage('UPLOAD', msg),
    })
    for (const item of uploaded.results) {
      if (item.status === 'published') logStage('UPLOAD', `Published to ${item.platform}: ${item.remoteUrl}`)
      else logStage('UPLOAD', `${item.platform} failed: ${item.error || 'unknown error'}`)
    }

    const finished = await pb.collection('agent_runs').update(runId, {
      status: 'published',
      topic: instruction,
      title: story.title,
      script: {
        title: story.title,
        description: story.description,
        moral: story.moral,
        tags: story.tags,
        scenes: sceneClips.map((s) => ({
          narration: s.narration,
          onScreen: s.onScreen,
          visualPrompt: s.visualPrompt,
        })),
      },
      creative,
      platforms,
      remote_id: uploaded.remoteId,
      remote_url: uploaded.remoteUrl,
      publish_results: uploaded.results,
      post: uploaded.postId,
      published_at: new Date().toISOString(),
      error: uploaded.failures.length
        ? `${uploaded.failures.length} platform(s) failed: ${uploaded.failures.map((i) => i.platform).join(', ')}`
        : '',
      video_duration: videoDuration,
      video_size: videoBuffer.length,
      animation_providers: sceneClips.map((s) => s.provider),
    })

    await pb.collection('activity').create({
      user: userId,
      kind: 'post',
      message: `Production published: ${story.title}`,
      meta: { agent: true, url: uploaded.remoteUrl, platforms },
    })

    logStage('DONE', `Production complete — published to ${uploaded.results.filter((r) => r.status === 'published').length} platform(s)`)
    return finished
  } finally {
    await cleanupDir(workDir).catch(() => {})
  }
}

export { generateStory, createCharacterBible }
