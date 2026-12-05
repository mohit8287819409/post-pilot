import express from 'express'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { pb, pbAdminFetch } from '../pb.js'
import { requireUser } from '../auth.js'
import { buildAnalysis, isRunning, runAgent, scheduleNextRun } from '../agent/pilot.js'
import { creativeFromSettings, optionsPayload } from '../agent/options.js'
import { CHARACTER_PRESETS } from '../agent/options.js'
import { TOPIC_LIBRARY, suggestedTopics } from '../agent/topics.js'
import { billingForUser } from '../plans.js'
import { PLATFORMS, PLATFORM_META } from '../publish.js'
import { mimeFor } from '../media.js'
import multer from 'multer'
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024 } })

export const agentRouter = express.Router()

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

const DEFAULTS = {
  enabled: false,
  niche: '',
  region: 'IN',
  visibility: 'public',
  max_per_day: 1,
  language: 'hinglish',
  voice: 'Kore',
  style: 'bold',
  music: 'auto',
  transition: 'auto',
  caption_style: 'auto',
  aspect: '9:16',
  duration: 35,
  target_platforms: ['youtube'],
  topic_category: '',
  watermark: '',
  visual_mode: 'trending',
  character_preset: 'cute-baby',
  character_prompt: '',
  motion: 'auto',
}

// The AI cartoon renderer is a paid feature: it burns a lot of image
// generations per video.
function cartoonAllowed(billing) {
  if (billing?.admin) return true
  return ['creator', 'studio'].includes(billing?.planId)
}

function cleanPlatforms(value) {
  const list = Array.isArray(value) ? value : []
  const seen = []
  for (const platform of list) {
    if (PLATFORMS.includes(platform) && !seen.includes(platform)) seen.push(platform)
  }
  return seen.length ? seen : ['youtube']
}

function serializeSettings(settings, billing) {
  const creative = creativeFromSettings(settings)
  const maxAllowed = Math.min(10, Math.max(1, billing?.plan?.limits?.maxPerDay || 1))
  const cartoon = cartoonAllowed(billing)
  return {
    enabled: Boolean(settings.enabled),
    niche: settings.niche || '',
    region: settings.region || 'IN',
    visibility: settings.visibility || 'public',
    max_per_day: Math.min(maxAllowed, Math.max(1, Number(settings.max_per_day) || 1)),
    ...creative,
    caption_style: creative.captionStyle,
    visual_mode: cartoon ? creative.visualMode : 'trending',
    character_preset: CHARACTER_PRESETS.some((preset) => preset.id === creative.characterPreset)
      ? creative.characterPreset
      : 'cute-baby',
    character_prompt: creative.characterPrompt,
    motion: creative.motion,
    cartoon_available: cartoon,
    target_platforms: cleanPlatforms(settings.target_platforms),
    topic_category: TOPIC_LIBRARY.some((category) => category.id === settings.topic_category)
      ? settings.topic_category
      : '',
    last_run_at: settings.last_run_at || '',
    next_run_at: settings.next_run_at || '',
    max_per_day_allowed: maxAllowed,
  }
}

export async function settingsFor(userId) {
  const filter = pb.filter('user = {:user}', { user: userId })
  const existing = await pb.collection('agent_settings').getFullList({
    filter,
    sort: '-updated',
  })
  if (existing.length) {
    const keep = existing.find((row) => row.enabled) || existing[0]
    for (const row of existing) {
      if (row.id !== keep.id) await pb.collection('agent_settings').delete(row.id).catch(() => {})
    }
    return keep
  }
  try {
    return await pb.collection('agent_settings').create({
      user: userId,
      ...DEFAULTS,
      last_run_at: '',
      next_run_at: '',
    })
  } catch (err) {
    // A parallel request may have created the row first (unique index on user).
    const retry = await pb.collection('agent_settings').getFullList({ filter, sort: '-updated' })
    if (retry.length) return retry[0]
    throw err
  }
}

agentRouter.get('/options', requireUser, ah(async (req, res) => {
  const billing = await billingForUser(req.user.id)
  res.json({
    ...optionsPayload(),
    platforms: PLATFORMS.map((platform) => ({
      id: platform,
      label: PLATFORM_META[platform].label,
      color: PLATFORM_META[platform].color,
      configured: Boolean(PLATFORM_META[platform].configured?.()),
    })),
    plan: {
      id: billing.planId,
      name: billing.plan.name,
      limits: billing.plan.limits,
      usage: billing.usage,
      withinQuota: billing.withinQuota,
    },
  })
}))

agentRouter.get('/topics', requireUser, ah(async (req, res) => {
  const settings = await settingsFor(req.user.id)
  const niche = String(req.query.niche ?? settings.niche ?? '').slice(0, 200)
  const region = String(req.query.region ?? settings.region ?? 'IN').slice(0, 5)
  res.json({
    categories: TOPIC_LIBRARY,
    suggested: suggestedTopics({ niche, region }),
    selected: TOPIC_LIBRARY.some((category) => category.id === settings.topic_category)
      ? settings.topic_category
      : '',
  })
}))

agentRouter.get('/settings', requireUser, ah(async (req, res) => {
  const [settings, billing] = await Promise.all([
    settingsFor(req.user.id),
    billingForUser(req.user.id),
  ])
  res.json({
    settings: serializeSettings(settings, billing),
    running: isRunning(req.user.id),
    plan: {
      id: billing.planId,
      name: billing.plan.name,
      usage: billing.usage,
      limits: billing.plan.limits,
      withinQuota: billing.withinQuota,
      admin: billing.admin,
    },
  })
}))

agentRouter.put('/settings', requireUser, ah(async (req, res) => {
  const [settings, billing] = await Promise.all([
    settingsFor(req.user.id),
    billingForUser(req.user.id),
  ])
  const data = {}

  if (typeof req.body?.enabled === 'boolean') {
    if (req.body.enabled && !billing.plan.limits.autopilot && !billing.admin) {
      return res.status(403).json({
        error: 'Auto Pilot is available on Creator and Studio plans.',
        code: 'PLAN_REQUIRED',
        plan: billing.planId,
      })
    }
    data.enabled = req.body.enabled
  }
  if (typeof req.body?.niche === 'string') data.niche = req.body.niche.slice(0, 200)
  if (typeof req.body?.region === 'string') data.region = req.body.region.slice(0, 5) || 'IN'
  if (['public', 'private', 'unlisted'].includes(req.body?.visibility)) data.visibility = req.body.visibility
  if (Number.isFinite(Number(req.body?.max_per_day))) {
    const maxAllowed = Math.min(10, Math.max(1, billing.plan.limits.maxPerDay))
    data.max_per_day = Math.max(1, Math.min(maxAllowed, Number(req.body.max_per_day)))
  }

  const current = serializeSettings(settings, billing)
  const creative = creativeFromSettings(current, req.body || {})
  data.language = creative.language
  data.voice = creative.voice
  data.style = creative.style
  data.music = creative.music
  data.transition = creative.transition
  data.caption_style = creative.captionStyle
  data.aspect = creative.aspect
  data.duration = creative.duration
  data.watermark = creative.watermark
  data.motion = creative.motion
  data.character_prompt = creative.characterPrompt

  if (creative.visualMode === 'cartoon') {
    if (!cartoonAllowed(billing)) {
      return res.status(403).json({
        error: 'AI cartoon videos are available on Creator and Studio plans.',
        code: 'PLAN_REQUIRED',
        plan: billing.planId,
      })
    }
    data.visual_mode = 'cartoon'
    data.character_preset = CHARACTER_PRESETS.some((preset) => preset.id === creative.characterPreset)
      ? creative.characterPreset
      : 'cute-baby'
  } else {
    data.visual_mode = 'trending'
    // Keep the character settings so switching back and forth does not lose
    // the custom character.
    data.character_preset = CHARACTER_PRESETS.some((preset) => preset.id === creative.characterPreset)
      ? creative.characterPreset
      : settings.character_preset || 'cute-baby'
  }

  if (Array.isArray(req.body?.target_platforms)) {
    data.target_platforms = cleanPlatforms(req.body.target_platforms)
  }
  if (typeof req.body?.topic_category === 'string') {
    data.topic_category = TOPIC_LIBRARY.some((category) => category.id === req.body.topic_category)
      ? req.body.topic_category
      : ''
  }

  const updated = await pb.collection('agent_settings').update(settings.id, data)
  res.json({ settings: serializeSettings(updated, billing) })
}))

agentRouter.get('/analysis', requireUser, ah(async (req, res) => {
  const settings = await settingsFor(req.user.id)
  const analysis = await buildAnalysis(req.user.id, {
    niche: req.query.niche ?? settings.niche ?? '',
    region: req.query.region ?? settings.region ?? 'IN',
  })
  res.json({ analysis })
}))

agentRouter.post('/run', requireUser, ah(async (req, res) => {
  if (isRunning(req.user.id)) {
    return res.status(409).json({ error: 'An agent run is already in progress.' })
  }

  const billing = await billingForUser(req.user.id)
  if (!billing.withinQuota) {
    return res.status(402).json({
      error: `Your ${billing.plan.name} plan has used all ${billing.usage.limit} AI videos this month. Upgrade to keep creating.`,
      code: 'QUOTA_REACHED',
      billing,
    })
  }

  const settings = await settingsFor(req.user.id)
  const instruction = String(req.body?.instruction || '').slice(0, 500)
  const visibility = ['public', 'private', 'unlisted'].includes(req.body?.visibility)
    ? req.body.visibility
    : settings.visibility || 'public'
  // Default to preview-only for manual runs; user approves before upload.
  const publish = req.body?.publish === true
  const productionMode = req.body?.production_mode === true || req.body?.productionMode === true
  const creative = creativeFromSettings(settings, req.body || {})
  if (creative.visualMode === 'cartoon' && !cartoonAllowed(billing)) {
    return res.status(403).json({
      error: 'AI cartoon videos are available on Creator and Studio plans.',
      code: 'PLAN_REQUIRED',
      plan: billing.planId,
    })
  }
  const platforms = cleanPlatforms(
    Array.isArray(req.body?.platforms) ? req.body.platforms : settings.target_platforms,
  )
  const topicCategory = TOPIC_LIBRARY.some(
    (category) => category.id === (req.body?.topic_category ?? settings.topic_category),
  )
    ? req.body?.topic_category ?? settings.topic_category
    : ''

  const run = await pb.collection('agent_runs').create({
    user: req.user.id,
    status: 'queued',
    instruction,
    visibility,
    creative,
    platforms,
    log: ['Queued…'],
  })

  // Fire and forget: the agent keeps working in the background.
  // When productionMode is on, the pipeline stops at 'preview' for user
  // approval before publishing. A separate POST /agent/approve/:runId
  // publishes the preview.
  runAgent({
    userId: req.user.id,
    instruction,
    visibility,
    publish: productionMode ? false : publish,
    runId: run.id,
    options: creative,
    platforms,
    topicCategory,
    productionMode,
  })
    .then(async (finished) => {
      await pb.collection('agent_settings').update(settings.id, {
        last_run_at: new Date().toISOString(),
      })
      return finished
    })
    .catch((err) => console.error('[agent]', err))

  res.json({ run, queued: true, creative, platforms, productionMode, awaitingApproval: productionMode })
}))

/**
 * Approve a preview run and publish it to the selected platforms.
 * Requires Creator/Studio plan for cartoon videos.
 */
agentRouter.post('/approve/:runId', requireUser, ah(async (req, res) => {
  const run = await pb.collection('agent_runs').getOne(req.params.runId).catch(() => null)
  if (!run || run.user !== req.user.id) return res.status(404).json({ error: 'Run not found' })
  if (run.status !== 'preview') {
    return res.status(400).json({ error: 'Only preview runs can be approved for publishing.' })
  }

  const billing = await billingForUser(req.user.id)
  const creative = run.creative || {}
  if (creative.visualMode === 'cartoon' && !cartoonAllowed(billing)) {
    return res.status(403).json({
      error: 'AI cartoon videos are available on Creator and Studio plans.',
      code: 'PLAN_REQUIRED',
      plan: billing.planId,
    })
  }

  const { runProductionPipeline } = await import('../agent/productionPipeline.js')

  const finished = await runProductionPipeline({
    userId: req.user.id,
    instruction: run.instruction,
    visibility: run.visibility,
    publish: true,
    platforms: run.platforms || ['youtube'],
    runId: run.id,
    options: creative,
  })

  res.json({
    run: {
      id: finished.id,
      status: finished.status,
      title: finished.title,
      remote_url: finished.remote_url,
      error: finished.error,
    },
  })
}))


agentRouter.get('/runs', requireUser, ah(async (req, res) => {
  const runs = await pb.collection('agent_runs').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
    sort: '-created',
  })
  res.json({
    items: runs.map((run) => ({
      id: run.id,
      status: run.status,
      instruction: run.instruction,
      topic: run.topic,
      title: run.title,
      remote_id: run.remote_id,
      remote_url: run.remote_url,
      publish_results: run.publish_results || [],
      creative: run.creative || {},
      platforms: run.platforms || [],
      published_at: run.published_at,
      created: run.created,
      error: run.error,
      log: run.log || [],
      script: run.script,
      video: run.video?.[0] || '',
    })),
    running: isRunning(req.user.id),
  })
}))


// ---------- FEATURE 3: REFERENCE INPUT ----------
const YOUTUBE_ID_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})(?:[&?#].*)?$|^(?:https?:\/\/)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?#].*)?$/;

function extractYouTubeId(url) {
  const m = String(url || '').trim().match(YOUTUBE_ID_RE)
  return m ? (m[1] || m[2]) : null
}

async function runFfmpeg(args, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const ffmpegMod = require('ffmpeg-static')
    const ffmpeg = ffmpegMod.default || ffmpegMod
    const child = spawn(ffmpeg, args, { windowsHide: true })
    let err = ''
    child.stderr.on('data', (chunk) => { err += chunk.toString() })
    child.on('close', (code) => (code === 0 ? resolve(err) : reject(new Error(err.slice(-800) || `ffmpeg exited ${code}`))))
    child.on('error', reject)
  })
}

async function analyzeVideoFrames(videoPath) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'pp-ref-'))
  try {
    const probe = await runFfmpeg(['-hide_banner', '-i', videoPath], { timeout: 60000 })
    const durMatch = probe.match(/Duration:s*(d+):(d+):(d+.?d*)/)
    let duration = 0
    if (durMatch) duration = Number(durMatch[1])*3600 + Number(durMatch[2])*60 + Number(durMatch[3])
    const frameDir = path.join(tmp, 'frames')
    await mkdir(frameDir, { recursive: true })
    await runFfmpeg([
      '-hide_banner', '-y', '-i', videoPath,
      '-vf', 'fps=1/3,scale=720:-1',
      '-frames:v', '8',
      path.join(frameDir, 'f-%02d.jpg'),
    ], { timeout: 120000 }).catch(async () => {
      await runFfmpeg(['-hide_banner', '-y', '-i', videoPath, '-frames:v', '1', path.join(frameDir, 'f-01.jpg')])
    })
    const { readdir } = await import('node:fs/promises')
    const files = await readdir(frameDir)
    const images = []
    for (const f of files.slice(0, 8)) {
      images.push(await readFile(path.join(frameDir, f)))
    }
    return { duration, images }
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {})
  }
}

async function generateStyleBriefFromImages(images, sourceType, context) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is required for reference analysis')
  const parts = images.filter(Boolean).map((buf) => ({
    inlineData: { mimeType: 'image/jpeg', data: buf.toString('base64') },
  }))
  parts.push({ text: `You are a video style analyst. Analyse this ${sourceType} reference and produce a STYLE BRIEF ONLY. Do NOT copy names, characters, brands or channels. Return strict JSON: {artStyle, colorPalette, characterArchetype, cameraWork, pacingCutsPer10s, videoLength, hookType, storyStructure, captionStyle, musicMood, narrationStyle, conceptGuard}. context: ${context}` })
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] }),
    signal: AbortSignal.timeout(60000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error?.message || 'Gemini vision analysis failed')
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  } catch {
    return { artStyle: 'cartoon', colorPalette: 'bright', characterArchetype: 'original', cameraWork: 'medium shots', pacingCutsPer10s: 3, videoLength: 30, hookType: 'curiosity', storyStructure: 'hook-beat-payoff', captionStyle: 'bold', musicMood: 'upbeat', narrationStyle: 'energetic', conceptGuard: 'original only' }
  }
}

agentRouter.post('/reference/analyze', requireUser, upload.fields([{ name: 'file', maxCount: 1 }]), ah(async (req, res) => {
  const { youtubeLink, concept, ownsRights } = req.body || {}
  const owns = String(ownsRights || '').toLowerCase() === 'true'
  let brief = null
  let sourceType = 'unknown'

  if (youtubeLink) {
    const ytId = extractYouTubeId(youtubeLink)
    if (!ytId) return res.status(400).json({ error: 'Invalid YouTube link' })
    sourceType = 'youtube'
    let metadata = {}
    try {
      const accounts = await pb.collection('social_accounts').getFullList({
        filter: pb.filter('user = {:user} && platform = {:platform} && status = {:status}', { user: req.user.id, platform: 'youtube', status: 'connected' }),
        sort: '-updated',
      }).catch(() => [])
      if (accounts.length) {
        const token = accounts[0].access_token
        const metaRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ytId)}`, { headers: { Authorization: `Bearer ${token}` } })
        if (metaRes.ok) metadata = await metaRes.json()
      }
    } catch {}
    const thumbnailUrl = metadata.items?.[0]?.snippet?.thumbnails?.maxres?.url || metadata.items?.[0]?.snippet?.thumbnails?.default?.url
    let images = []
    if (thumbnailUrl) {
      try {
        const thumbRes = await fetch(thumbnailUrl)
        if (thumbRes.ok) images.push(Buffer.from(await thumbRes.arrayBuffer()))
      } catch {}
    }
    brief = await generateStyleBriefFromImages(images.length ? images : [Buffer.from('')], 'YouTube video', concept || '')
  } else if (req.files?.file) {
    const file = req.files.file[0]
    if (!owns) {
      if (!file.mimetype.startsWith('image/')) return res.status(400).json({ error: 'Only images allowed for non-owned reference' })
      if (file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'Image must be <= 10 MB' })
      sourceType = 'image'
      brief = await generateStyleBriefFromImages([file.buffer], 'image', concept || '')
    } else {
      if (file.mimetype.startsWith('image/')) {
        if (file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'Image must be <= 10 MB' })
        sourceType = 'owned-image'
        brief = await generateStyleBriefFromImages([file.buffer], 'owned image', concept || '')
        brief.referenceImage = file.buffer.toString('base64')
        brief.referenceMime = file.mimetype
      } else if (file.mimetype.startsWith('video/')) {
        if (file.size > 200 * 1024 * 1024) return res.status(400).json({ error: 'Video must be <= 200 MB' })
        sourceType = 'owned-video'
        const tmp = await mkdtemp(path.join(os.tmpdir(), 'pp-ref-'))
        try {
          const filePath = path.join(tmp, 'input' + (file.originalname || '.mp4'))
          await writeFile(filePath, file.buffer)
          const { duration, images } = await analyzeVideoFrames(filePath)
          brief = await generateStyleBriefFromImages(images, 'owned video', concept || '')
          brief.referenceVideoDuration = duration
          brief.referenceImage = images[0]?.toString('base64') || ''
          brief.referenceMime = 'image/jpeg'
        } finally {
          await rm(tmp, { recursive: true, force: true }).catch(() => {})
        }
      } else {
        return res.status(400).json({ error: 'Unsupported file type' })
      }
    }
  } else {
    return res.status(400).json({ error: 'Provide a YouTube link or upload a file' })
  }

  const staging = await pb.collection('agent_runs').create({
    user: req.user.id,
    status: 'queued',
    instruction: concept || '',
    creative: {
      referenceSource: sourceType,
      styleBrief: brief,
      ownsRights: owns,
      referenceYoutubeLink: youtubeLink || '',
      conceptText: concept || '',
    },
    log: ['Reference analysed'],
  })

  res.json({
    runId: staging.id,
    sourceType,
    ownsRights: owns,
    styleBrief: brief,
    concept: brief?.conceptGuard ? 'original-concept-from-style' : (concept || ''),
    notice: 'Output uses an original character inspired by the style. Copying another creator\'s character or video is not supported.',
  })
}))

agentRouter.get('/runs/:id', requireUser, ah(async (req, res) => {
  const run = await pb.collection('agent_runs').getOne(req.params.id).catch(() => null)
  if (!run || run.user !== req.user.id) return res.status(404).json({ error: 'Run not found' })
  res.json({ run })
}))

agentRouter.get('/runs/:id/files/:filename', requireUser, ah(async (req, res) => {
  const run = await pb.collection('agent_runs').getOne(req.params.id).catch(() => null)
  if (!run || run.user !== req.user.id) return res.status(404).json({ error: 'Run not found' })
  const filename = req.params.filename
  if (!(run.video || []).includes(filename)) return res.status(404).json({ error: 'File not found' })

  const upstream = await pbAdminFetch(
    `/api/files/${run.collectionId}/${run.id}/${encodeURIComponent(filename)}`,
    { headers: { Range: req.headers.range || '' } },
  )
  if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status).end()
  res.setHeader('Content-Type', mimeFor(filename))
  res.setHeader('Accept-Ranges', 'bytes')
  const length = upstream.headers.get('content-length')
  if (length) res.setHeader('Content-Length', length)
  const range = upstream.headers.get('content-range')
  if (range) res.setHeader('Content-Range', range)
  if (upstream.status === 206) res.status(206)
  res.send(Buffer.from(await upstream.arrayBuffer()))
}))

agentRouter.post('/schedule', requireUser, ah(async (req, res) => {
  const settings = await settingsFor(req.user.id)
  const analysis = await buildAnalysis(req.user.id, {
    niche: settings.niche,
    region: settings.region,
  })
  const next = await scheduleNextRun(req.user.id, analysis)
  res.json({ next_run_at: next.toISOString(), suggestions: analysis.suggestions })
}))
