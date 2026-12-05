import path from 'node:path'
import os from 'node:os'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { pb, pbAdminFetch } from '../pb.js'
import { generateCartoonScript, generateScript, synthesizeSpeech } from './creator.js'
import { runProductionPipeline } from './productionPipeline.js'
import { generateCartoonScenes } from './cartoon.js'
import { renderVideo, cleanupDir, normalizeAudio } from './renderer.js'
import { getChannel, getRecentVideos, getTrending, clusterTopics, performanceByHour } from './analysis.js'
import { buildSuggestions } from '../tools/besttime.js'
import { aspectById, creativeFromSettings } from './options.js'
import { topicForCategory } from './topics.js'
import { PLATFORMS, prepareTargets, processPost } from '../publish.js'

const running = new Map()
const globalRendering = new Set()

export function isRunning(userId) {
  return running.has(userId)
}

/**
 * Starts tasks immediately but only runs `limit` at a time. Each call returns
 * a promise that resolves as soon as that individual task finishes, so slow
 * work can stream into the renderer while later tasks are still running.
 */
function createTaskQueue(limit) {
  let active = 0
  const pending = []
  function pump() {
    while (active < limit && pending.length) {
      const { task, resolve, reject } = pending.shift()
      active++
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          active--
          pump()
        })
    }
  }
  return (task) =>
    new Promise((resolve, reject) => {
      pending.push({ task, resolve, reject })
      pump()
    })
}

function pickSlot(suggestions) {
  const slot = suggestions.top?.[0]
  if (!slot) return new Date(Date.now() + 60 * 60 * 1000)
  return new Date(slot.iso)
}

async function liveYouTubeAccount(userId) {
  const accounts = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user} && platform = "youtube"', { user: userId }),
  })
  const account = accounts.find((a) => !a.demo)
  if (!account) throw new Error('Connect a YouTube channel first (Accounts → YouTube → Connect).')
  return account
}

async function settingsFor(userId) {
  const rows = await pb.collection('agent_settings').getFullList({
    filter: pb.filter('user = {:user}', { user: userId }),
    sort: '-updated',
  })
  return rows.find((row) => row.enabled) || rows[0] || {}
}

function trendingTopic(analysis) {
  const top = [...(analysis.trending || [])].sort((a, b) => (b.score || 0) - (a.score || 0))[0]
  if (!top?.title) return ''
  const cleaned = String(top.title)
    .split('|')[0]
    .split(' - ')[0]
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length < 8) return ''
  const topic = cleaned.slice(0, 90).trim()
  return top.channel ? `${topic} (trending on ${top.channel})` : topic
}

export async function buildAnalysis(userId, { niche = '', region = 'IN', light = false } = {}) {
  const account = await liveYouTubeAccount(userId)

  const { channel } = await getChannel(account)

  if (light) {
    // Manual runs already know their topic. Skip the two costly trending
    // searches and start writing immediately.
    return {
      channel,
      account: { id: account.id, name: account.account_name },
      topVideos: [],
      trending: [],
      topics: [],
      bestHours: [],
      suggestions: buildSuggestions({ posts: [], targets: [], timezone: 'UTC' }),
      niche: niche || channel.keywords.slice(0, 5).join(' '),
      region,
      light: true,
    }
  }

  const videos = await getRecentVideos(account, channel, 25)
  const trending = await getTrending(account, { region, niche, limit: 30 })
  const topics = clusterTopics(trending, 10)

  const suggestions = buildSuggestions({
    posts: videos.map((v) => ({
      status: 'published',
      published_at: v.publishedAt,
      created: v.publishedAt,
    })),
    targets: [],
    timezone: 'UTC',
  })

  const hours = performanceByHour(videos, 'UTC')

  const topVideos = [...videos]
    .sort((a, b) => b.views - a.views)
    .slice(0, 5)
    .map((v) => ({ id: v.id, title: v.title, views: v.views, likes: v.likes, publishedAt: v.publishedAt }))

  const rising = trending
    .filter((t) => t.source === 'rising' || t.score >= 2)
    .slice(0, 8)
    .map((t) => ({ id: t.id, title: t.title, channel: t.channel, views: t.views, score: t.score }))

  return {
    channel,
    account: { id: account.id, name: account.account_name },
    topVideos,
    trending: rising,
    topics,
    bestHours: hours.slice(0, 5),
    suggestions,
    niche: niche || channel.keywords.slice(0, 5).join(' '),
    region,
  }
}

export async function chooseTopic(analysis, instruction = '', topicCategory = '') {
  if (instruction.trim()) return { topic: instruction.trim(), source: 'instruction' }

  if (topicCategory) {
    const idea = topicForCategory(topicCategory, {
      niche: analysis.niche,
      seed: analysis.channel?.title || '',
    })
    if (idea) return { topic: idea, source: 'topic library' }
  }

  // The single strongest trending video is a better signal than a generic cluster.
  const fromTrending = trendingTopic(analysis)
  if (fromTrending) return { topic: fromTrending, source: 'trending' }

  const scored = [...(analysis.topics || [])].sort((a, b) => b.score - a.score)
  if (!scored.length) {
    const fallback = analysis.channel?.title || 'creator tips'
    return { topic: fallback, source: 'trending' }
  }
  const best = scored[0]
  const example = best.examples?.[0]
  return { topic: example ? `${best.topic} (like: ${example})` : best.topic, source: 'trending' }
}

export async function createVideo({ userId, analysis, topic, instruction = '', visibility = 'public', options = {} }) {
  const account = await liveYouTubeAccount(userId)
  const creative = creativeFromSettings({}, options)
  const cartoon = creative.visualMode === 'cartoon'
  const script = cartoon
    ? await generateCartoonScript({
        topic,
        niche: analysis.niche,
        tone: 'funny',
        duration: creative.duration,
        language: creative.language,
        style: creative.style,
        characterPreset: creative.characterPreset,
      })
    : await generateScript({
        topic,
        niche: analysis.niche,
        tone: 'energetic',
        duration: creative.duration,
        language: creative.language,
        style: creative.style,
        reference: (analysis.trending || []).map((t) => t.title).slice(0, 5),
      })
  if (!script.scenes.length) throw new Error('The AI script came back empty. Try another topic.')

  const media = cartoon
    ? await generateCartoonScenes({
        scenes: script.scenes,
        characterPreset: creative.characterPreset,
        characterPrompt: creative.characterPrompt,
        aspect: creative.aspect,
      })
    : await generateCartoonScenes({
        scenes: script.scenes,
        characterPreset: creative.characterPreset || 'mascot',
        characterPrompt:
          creative.characterPrompt ||
          'Original cinematic 3D illustration style, consistent main subject across scenes, high detail, dramatic lighting, no real people, no copyrighted characters, no logos, no text.',
        aspect: creative.aspect,
      })
  const missing = media.filter((item) => !item?.buffer?.length).length
  if (missing) throw new Error(`Visual generation failed for ${missing} scene(s). No placeholder/thumbnail fallback is allowed.`)

  const workDir = await mkdtemp(path.join(os.tmpdir(), 'postpilot-agent-'))
  try {
    const scenes = []
    for (let i = 0; i < script.scenes.length; i++) {
      const scene = script.scenes[i]
      const speech = await synthesizeSpeech(scene.narration, { voice: creative.voice })
      const audio = normalizeAudio(speech.buffer, speech.mimeType)
      scenes.push({
        ...scene,
        image: media[i]?.buffer || null,
        credit: media[i]?.credit || '',
        audio: audio.data,
      })
    }

    const aspect = aspectById(creative.aspect)
    const { outputPath, bytes } = await renderVideo({
      scenes,
      workDir,
      width: aspect.width,
      height: aspect.height,
      aspect: creative.aspect,
      style: creative.style,
      music: creative.music,
      transition: creative.transition,
      captionStyle: creative.captionStyle,
      watermark: creative.watermark,
      motion: creative.motion === 'auto' ? (cartoon ? 'zoom' : 'pan') : creative.motion,
    })

    return { script, outputPath, bytes }
  } catch (err) {
    await cleanupDir(workDir)
    throw err
  }
}

/**
 * Creates the post, attaches the rendered video, then publishes through the
 * same target pipeline used by the composer. One video can go to every selected
 * platform that has a connected account.
 */
export async function uploadVideo({
  userId,
  script,
  outputPath,
  visibility = 'public',
  platforms = ['youtube'],
  log = () => {},
}) {
  const accounts = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user}', { user: userId }),
  })
  const available = new Set(accounts.map((account) => account.platform))
  const requested = Array.isArray(platforms) && platforms.length ? platforms : ['youtube']
  const selected = requested.filter((platform) => PLATFORMS.includes(platform) && available.has(platform))
  const skipped = requested.filter((platform) => !selected.includes(platform))

  if (skipped.length) log(`Skipped not connected: ${skipped.join(', ')}`)
  if (!selected.length) {
    throw new Error(`No connected account for the selected platforms (${requested.join(', ')}).`)
  }

  const tags = (script.tags || []).map((tag) => `#${tag}`).join(' ')
  const post = await pb.collection('posts').create({
    user: userId,
    title: script.title,
    content: `${script.description}\n\n${tags}`.trim().slice(0, 20000),
    status: 'draft',
    timezone: 'UTC',
    share_token: Math.random().toString(36).slice(2, 14),
    visibility,
  })

  const buffer = await readFile(outputPath)
  const form = new FormData()
  form.append('media', new Blob([buffer], { type: 'video/mp4' }), 'agent_short.mp4')
  const saved = await pbAdminFetch(`/api/collections/posts/records/${post.id}`, {
    method: 'PATCH',
    body: form,
  })
  if (!saved.ok) throw new Error(`Could not attach the video to the post (${saved.status})`)
  const updated = await saved.json()

  await prepareTargets(updated, selected)
  await processPost(post.id)

  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post}', { post: post.id }),
    sort: 'created',
  })
  const results = targets.map((target) => ({
    platform: target.platform,
    label: target.platform,
    status: target.status,
    remoteId: target.remote_id || '',
    remoteUrl: target.remote_url || '',
    error: target.error || '',
  }))
  const published = results.filter((result) => result.status === 'published')
  const failures = results.filter((result) => result.status !== 'published')

  if (!published.length) {
    const detail = failures.map((item) => `${item.platform}: ${item.error || 'failed'}`).join(' | ')
    throw new Error(detail || 'Every platform rejected the upload.')
  }

  const primary = published.find((item) => item.platform === 'youtube') || published[0]
  return {
    postId: post.id,
    remoteId: primary.remoteId,
    remoteUrl: primary.remoteUrl,
    results,
    failures,
    skipped,
  }
}

export async function runAgent({
  userId,
  instruction = '',
  visibility = 'public',
  analysis = null,
  publish = true,
  runId = '',
  onLog = () => {},
  options = {},
  platforms = [],
  topicCategory = '',
  productionMode = false,
}) {
  if (running.has(userId)) throw new Error('An agent run is already in progress.')
  const maxConcurrent = Math.max(1, Number(process.env.MAX_CONCURRENT_RENDERS || '1'))
  if (globalRendering.size >= maxConcurrent) throw new Error('Server is busy rendering another video. Please try again shortly.')
  running.set(userId, true)
  globalRendering.add(userId)
  console.log('[DEBUG] runAgent started for user', userId, 'productionMode=', productionMode)

  // Default path: full production pipeline for all visual modes.
  // Manual runs default to preview-only (publish=false) at route level.
  return runProductionPipeline({
    userId,
    instruction,
    visibility,
    publish,
    runId,
    onLog,
    options,
    platforms,
    topicCategory,
    analysis,
  })

  const saved = await settingsFor(userId)
    const creativeCheck = creativeFromSettings(saved, options)
    if (creativeCheck.visualMode !== 'cartoon') {
      throw new Error('Production mode is currently available for AI cartoon videos only.')
    }
    return runProductionPipeline({
      userId,
      instruction,
      visibility,
      publish,
      runId,
      onLog,
      options,
      platforms,
      topicCategory,
    })
  }

  const saved = await settingsFor(userId)
  const creative = creativeFromSettings(saved, options)
  const selectedPlatforms = Array.isArray(platforms) && platforms.length
    ? platforms.filter((platform) => PLATFORMS.includes(platform))
    : Array.isArray(saved.target_platforms) && saved.target_platforms.length
      ? saved.target_platforms.filter((platform) => PLATFORMS.includes(platform))
      : ['youtube']
  const category = topicCategory || saved.topic_category || ''

  const run = runId
    ? await pb.collection('agent_runs').update(runId, {
        status: 'running',
        creative,
        platforms: selectedPlatforms,
      })
    : await pb.collection('agent_runs').create({
        user: userId,
        status: 'running',
        instruction: instruction.slice(0, 500),
        visibility,
        creative,
        platforms: selectedPlatforms,
        log: ['Started agent run…'],
      })

  const logLines = [...(run.log || [])]
  const log = (message) => {
    logLines.push(message)
    const lines = logLines.slice(-40)
    onLog(message)
    pb.collection('agent_runs').update(run.id, { log: lines }).catch(() => {})
  }

  try {
    const runStart = Date.now()
    const elapsed = (start) => `${Math.max(1, Math.round((Date.now() - start) / 1000))}s`

    const analysisStart = Date.now()
    const snapshot =
      analysis ||
      (await buildAnalysis(userId, {
        light: Boolean(instruction.trim()),
        niche: saved.niche || '',
        region: saved.region || 'IN',
      }))
    log(
      instruction.trim()
        ? `Channel checked: ${snapshot.channel.title} (${elapsed(analysisStart)})`
        : `Channel analysed: ${snapshot.channel.title} (${snapshot.channel.videos} videos, ${snapshot.channel.subscribers} subscribers, ${elapsed(analysisStart)})`,
    )
    const account = await liveYouTubeAccount(userId)

    const choice = await chooseTopic(snapshot, instruction, category)
    log(`Topic selected (${choice.source}): ${choice.topic}`)
    const cartoon = creative.visualMode === 'cartoon'
    log(
      `Studio: ${creative.language} voice ${creative.voice} · ${creative.style} template · ${creative.aspect}` +
        `${cartoon ? ` · AI cartoon (${creative.characterPreset})` : ''}` +
        `${creative.music === 'none' ? '' : ` · ${creative.music} music`}`,
    )

    const scriptStart = Date.now()
    const script = cartoon
      ? await generateCartoonScript({
          topic: choice.topic,
          niche: snapshot.niche,
          tone: 'funny',
          duration: creative.duration,
          language: creative.language,
          style: creative.style,
          characterPreset: creative.characterPreset,
        })
      : await generateScript({
          topic: choice.topic,
          niche: snapshot.niche,
          tone: 'energetic',
          duration: creative.duration,
          language: creative.language,
          style: creative.style,
          reference: (snapshot.trending || []).map((t) => t.title).slice(0, 5),
        })
    log(`Script ready: "${script.title}" (${script.scenes.length} scenes, ${elapsed(scriptStart)})`)

    const visualStart = Date.now()
    const mediaPromise = generateCartoonScenes({
      scenes: script.scenes,
      characterPreset: cartoon ? creative.characterPreset : (creative.characterPreset || 'mascot'),
      characterPrompt: cartoon
        ? creative.characterPrompt
        : (creative.characterPrompt || 'Original cinematic 3D illustration style, consistent main subject across scenes, high detail, dramatic lighting, no real people, no copyrighted characters, no logos, no text.'),
      aspect: creative.aspect,
      onProgress: ({ scene, total, failed, provider }) =>
        log(
          failed
            ? `Scene ${scene}/${total} visual failed (${elapsed(visualStart)})`
            : `Scene ${scene}/${total} visual ready${provider ? ` via ${provider}` : ''} (${elapsed(visualStart)})`,
        ),
    })

    // Voiceovers and photo search only share the script, so run them in
    // parallel. The renderer starts scene 1 as soon as its audio is ready.
    const ttsStart = Date.now()
    const ttsQueue = createTaskQueue(3)
    const scenes = script.scenes.map((scene, i) => {
      const audioPromise = ttsQueue(async () => {
        const speech = await synthesizeSpeech(scene.narration, { voice: creative.voice })
        const audio = normalizeAudio(speech.buffer, speech.mimeType)
        log(`Voiceover ${i + 1}/${script.scenes.length} ready (${elapsed(ttsStart)})`)
        return audio.data
      })
      audioPromise.catch(() => {})
      return { ...scene, image: null, credit: '', audio: audioPromise }
    })

    const media = await mediaPromise
    const withPhotos = media.filter((item) => item?.buffer?.length).length
    script.visualCredits = media.map((item) => (item?.buffer?.length ? item.credit : ''))
    script.visualVideoIds = media.map((item) => (item?.buffer?.length ? item.videoId : ''))
    log(`Visuals ready: ${withPhotos}/${script.scenes.length} scenes (${elapsed(visualStart)})`)
    const missingVisuals = media
      .map((item, i) => (!item?.buffer?.length ? i + 1 : null))
      .filter(Boolean)
    if (missingVisuals.length) {
      throw new Error(`Visual generation failed for scene(s) ${missingVisuals.join(', ')}. No placeholder/thumbnail fallback is allowed.`)
    }
    for (let i = 0; i < scenes.length; i++) {
      scenes[i].image = media[i]?.buffer || null
      scenes[i].credit = media[i]?.credit || ''
    }

    const aspect = aspectById(creative.aspect)
    const workDir = await mkdtemp(path.join(os.tmpdir(), 'postpilot-agent-'))
    let uploaded
    try {
      const renderStart = Date.now()
      const { outputPath, bytes } = await renderVideo({
        scenes,
        workDir,
        width: aspect.width,
        height: aspect.height,
        aspect: creative.aspect,
        style: creative.style,
        music: creative.music,
        transition: creative.transition,
        captionStyle: creative.captionStyle,
        watermark: creative.watermark,
        motion: creative.motion === 'auto' ? (cartoon ? 'zoom' : 'pan') : creative.motion,
        onProgress: ({ scene, total }) => log(`Rendering scene ${scene}/${total} (${elapsed(renderStart)})`),
      })
      log(`Video rendered in ${elapsed(renderStart)} (${Math.round(bytes / 1024)} KB, total ${elapsed(runStart)})`)

      const videoBuffer = await readFile(outputPath)
      await attachVideoToRun(run.id, videoBuffer)

      if (!publish) {
        log(`Preview ready in ${elapsed(runStart)} — not uploaded (preview mode)`)
        const preview = await pb.collection('agent_runs').update(run.id, {
          status: 'preview',
          topic: choice.topic,
          title: script.title,
          script,
          creative,
          platforms: selectedPlatforms,
          error: '',
        })
        return preview
      }

      const uploadStart = Date.now()
      uploaded = await uploadVideo({
        userId,
        script,
        outputPath,
        visibility,
        platforms: selectedPlatforms,
        log,
      })
      for (const item of uploaded.results) {
        if (item.status === 'published') log(`Published to ${item.platform}: ${item.remoteUrl}`)
        else log(`${item.platform} failed: ${item.error || 'unknown error'}`)
      }
      log(`Publishing finished in ${elapsed(uploadStart)} · total ${elapsed(runStart)}`)
    } finally {
      await cleanupDir(workDir)
    }

    const finished = await pb.collection('agent_runs').update(run.id, {
      status: 'published',
      topic: choice.topic,
      title: script.title,
      script,
      creative,
      platforms: selectedPlatforms,
      remote_id: uploaded.remoteId,
      remote_url: uploaded.remoteUrl,
      publish_results: uploaded.results,
      post: uploaded.postId,
      published_at: new Date().toISOString(),
      error: uploaded.failures.length
        ? `${uploaded.failures.length} platform(s) failed: ${uploaded.failures.map((item) => item.platform).join(', ')}`
        : '',
    })

    await pb.collection('activity').create({
      user: userId,
      kind: 'post',
      message: `Agent published: ${script.title}`,
      meta: { agent: true, url: uploaded.remoteUrl, platforms: selectedPlatforms },
    })

    return finished
  } catch (err) {
    const detail = err?.response?.data || err?.data || {}
    console.error('[agent]', err.message, JSON.stringify(detail).slice(0, 800))
    const failed = await pb.collection('agent_runs').update(run.id, {
      status: 'failed',
      error: String(err.message || err).slice(0, 2000),
    })
    return failed
  } finally {
    running.delete(userId)
    globalRendering.delete(userId)
  }
}

export async function scheduleNextRun(userId, analysis) {
  const slot = pickSlot(analysis.suggestions)
  const rows = await pb.collection('agent_settings').getFullList({
    filter: pb.filter('user = {:user}', { user: userId }),
  })
  for (const row of rows) {
    await pb.collection('agent_settings').update(row.id, { next_run_at: slot.toISOString() })
  }
  return slot
}

export async function attachVideoToRun(runId, buffer, filename = 'agent_short.mp4') {
  const form = new FormData()
  form.append('video', new Blob([buffer], { type: 'video/mp4' }), filename)
  const res = await pbAdminFetch(`/api/collections/agent_runs/records/${runId}`, {
    method: 'PATCH',
    body: form,
  })
  return res.ok
}

export async function writeAgentFile(runId, buffer, filename) {
  return attachVideoToRun(runId, buffer, filename)
}
