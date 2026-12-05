/**
 * Video Generation Adapters
 *
 * Connects Post Pilot to image-to-video providers so still cartoon frames
 * become actual animated clips (character movement, facial expressions,
 * lip-sync-ready motion) instead of static Ken Burns slideshows.
 *
 * Supported providers:
 *  - runwayml (Gen-3 Alpha / Gen-3 Alpha Turbo)
 *  - lumalabs (Dream Machine)
 *  - klingai (Kling 1.5 / 1.6)
 *  - fallback: ffmpeg zoom/pan on still frames (existing renderer behavior)
 *
 * Each adapter returns { buffer, mimeType, durationSeconds, provider }.
 * If a provider is not configured, it throws so the pipeline falls back.
 */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isQuotaOrRateError(message) {
  return /quota|rate limit|resource_exhausted|exceeded|unavailable|overloaded|429|503/i.test(message || '')
}

/* ------------------------------------------------------------------ *
 * Runway ML — Gen-3 Alpha image-to-video
 * https://dev.runwayml.com/reference/createimage-to-video
 * ------------------------------------------------------------------ */
async function runwayImageToVideo({ imageBuffer, mimeType, prompt, duration = 5, aspect = '9:16' }) {
  const apiKey = process.env.RUNWAYML_API_SECRET
  if (!apiKey) throw new Error('RUNWAYML_API_SECRET not configured')

  // Create the generation
  const createRes = await fetch('https://api.dev.runwayml.com/v1/image-to-video', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      promptImage: `data:${mimeType};base64,${imageBuffer.toString('base64')}`,
      promptText: prompt,
      duration: duration,
      ratio: aspect === '16:9' ? '1280:720' : aspect === '1:1' ? '1:1' : '9:16',
      model: 'gen3_alpha_turbo',
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!createRes.ok) {
    const body = await createRes.text().catch(() => '')
    throw new Error(`Runway create failed (${createRes.status}) ${body.slice(0, 300)}`)
  }
  const createData = await createRes.json()
  const taskId = createData.id
  if (!taskId) throw new Error('Runway returned no task ID')

  // Poll until complete
  const deadline = Date.now() + 300_000 // 5 minutes max
  while (Date.now() < deadline) {
    await sleep(5000)
    const pollRes = await fetch(`https://api.dev.runwayml.com/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(30_000),
    })
    if (!pollRes.ok) throw new Error(`Runway poll failed (${pollRes.status})`)
    const data = await pollRes.json()
    if (data.status === 'SUCCEEDED' || data.status === 'completed') {
      const url = data.output?.[0] || data.output
      if (!url) throw new Error('Runway succeeded but no output URL')
      return await downloadVideo(url, 'runway')
    }
    if (data.status === 'FAILED' || data.status === 'failed') {
      throw new Error(`Runway generation failed: ${data.failure || 'unknown error'}`)
    }
  }
  throw new Error('Runway generation timed out')
}

/* ------------------------------------------------------------------ *
 * Luma Labs — Dream Machine image-to-video
 * https://docs.lumalabs.ai/dream-machine-api
 * ------------------------------------------------------------------ */
async function lumaImageToVideo({ imageBuffer, mimeType, prompt, duration = 5, aspect = '9:16' }) {
  const apiKey = process.env.LUMA_API_KEY
  if (!apiKey) throw new Error('LUMA_API_KEY not configured')

  const createRes = await fetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      keyframes: {
        frame0: {
          type: 'image',
          url: `data:${mimeType};base64,${imageBuffer.toString('base64')}`,
        },
      },
      model: 'ray-2',
      aspect_ratio: aspect === '16:9' ? '16:9' : aspect === '1:1' ? '1:1' : '9:16',
      duration: duration,
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!createRes.ok) {
    const body = await createRes.text().catch(() => '')
    throw new Error(`Luma create failed (${createRes.status}) ${body.slice(0, 300)}`)
  }
  const createData = await createRes.json()
  const generationId = createData.id
  if (!generationId) throw new Error('Luma returned no generation ID')

  const deadline = Date.now() + 300_000
  while (Date.now() < deadline) {
    await sleep(6000)
    const pollRes = await fetch(`https://api.lumalabs.ai/dream-machine/v1/generations/${generationId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(30_000),
    })
    if (!pollRes.ok) throw new Error(`Luma poll failed (${pollRes.status})`)
    const data = await pollRes.json()
    if (data.state === 'completed') {
      const url = data.assets?.video || data.output?.url
      if (!url) throw new Error('Luma completed but no video URL')
      return await downloadVideo(url, 'luma')
    }
    if (data.state === 'failed') {
      throw new Error(`Luma generation failed: ${data.failure_reason || 'unknown error'}`)
    }
  }
  throw new Error('Luma generation timed out')
}

/* ------------------------------------------------------------------ *
 * Kling AI — image-to-video
 * https://www.klingai.com/api
 * ------------------------------------------------------------------ */
async function klingImageToVideo({ imageBuffer, mimeType, prompt, duration = 5, aspect = '9:16' }) {
  const apiKey = process.env.KLINGAI_API_KEY
  if (!apiKey) throw new Error('KLINGAI_API_KEY not configured')

  const createRes = await fetch('https://api.klingai.com/v1/videos/image2video', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image: `data:${mimeType};base64,${imageBuffer.toString('base64')}`,
      duration: duration,
      aspect_ratio: aspect === '16:9' ? '16:9' : aspect === '1:1' ? '1:1' : '9:16',
      model: 'kling-v1-6',
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!createRes.ok) {
    const body = await createRes.text().catch(() => '')
    throw new Error(`Kling create failed (${createRes.status}) ${body.slice(0, 300)}`)
  }
  const createData = await createRes.json()
  const taskId = createData.data?.task_id || createData.task_id
  if (!taskId) throw new Error('Kling returned no task ID')

  const deadline = Date.now() + 300_000
  while (Date.now() < deadline) {
    await sleep(6000)
    const pollRes = await fetch(`https://api.klingai.com/v1/videos/image2video/${taskId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(30_000),
    })
    if (!pollRes.ok) throw new Error(`Kling poll failed (${pollRes.status})`)
    const data = await pollRes.json()
    const status = data.data?.status || data.status
    if (status === 'succeed' || status === 'completed') {
      const url = data.data?.video_url || data.data?.url
      if (!url) throw new Error('Kling succeeded but no video URL')
      return await downloadVideo(url, 'kling')
    }
    if (status === 'failed') {
      throw new Error(`Kling generation failed: ${data.data?.msg || 'unknown error'}`)
    }
  }
  throw new Error('Kling generation timed out')
}

/* ------------------------------------------------------------------ *
 * Helper: download a video from a URL into a Buffer
 * ------------------------------------------------------------------ */
async function downloadVideo(url, provider) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`Failed to download ${provider} video (${res.status})`)
  const type = res.headers.get('content-type') || 'video/mp4'
  const buffer = Buffer.from(await res.arrayBuffer())
  if (buffer.length < 5000) throw new Error(`${provider} returned an empty video`)
  return { buffer, mimeType: type, provider }
}

/* ------------------------------------------------------------------ *
 * Google Veo (Gemini API) — image-to-video / text-to-video
 * Docs: https://ai.google.dev/gemini-api/docs/veo
 * REST: POST /v1beta/models/{model}:predictLongRunning
 *       poll GET /v1beta/{operationName}
 *       download response.generateVideoResponse.generatedSamples[0].video.uri
 * ------------------------------------------------------------------ */
async function veoImageToVideo({ imageBuffer, mimeType, prompt, duration = 5, aspect = '9:16' }) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured (required for Veo)')

  const model = process.env.VEO_MODEL || 'veo-3.1-generate-preview'
  const base = 'https://generativelanguage.googleapis.com/v1beta'
  const aspectRatio = aspect === '16:9' ? '16:9' : aspect === '1:1' ? '1:1' : '9:16'

  const instance = { prompt }
  if (imageBuffer?.length) {
    instance.image = {
      bytesBase64Encoded: imageBuffer.toString('base64'),
      mimeType: mimeType || 'image/png',
    }
  }

  const durationSeconds = Math.max(4, Math.min(8, Math.round(duration || 5)))

  const createRes = await fetch(`${base}/models/${encodeURIComponent(model)}:predictLongRunning`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      instances: [instance],
      parameters: {
        aspectRatio,
        durationSeconds,
        ...(process.env.VEO_RESOLUTION ? { resolution: process.env.VEO_RESOLUTION } : {}),
      },
    }),
    signal: AbortSignal.timeout(60_000),
  })

  const createData = await createRes.json().catch(() => ({}))
  if (!createRes.ok) {
    throw new Error(createData?.error?.message || `Veo create failed (${createRes.status})`)
  }
  const operationName = createData?.name
  if (!operationName) throw new Error('Veo returned no operation name')

  const deadline = Date.now() + 6 * 60_000
  while (Date.now() < deadline) {
    await sleep(8000)
    const pollRes = await fetch(`${base}/${operationName}`, {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(30_000),
    })
    const status = await pollRes.json().catch(() => ({}))
    if (!pollRes.ok) throw new Error(status?.error?.message || `Veo poll failed (${pollRes.status})`)
    if (status?.error) throw new Error(status.error.message || 'Veo generation failed')
    if (!status?.done) continue

    const samples = status?.response?.generateVideoResponse?.generatedSamples || []
    const uri = samples[0]?.video?.uri || samples[0]?.video?.url
    if (!uri) throw new Error('Veo completed but no video URI was returned')

    const dl = await fetch(uri, {
      headers: { 'x-goog-api-key': apiKey },
      redirect: 'follow',
      signal: AbortSignal.timeout(180_000),
    })
    if (!dl.ok) throw new Error(`Failed to download Veo video (${dl.status})`)
    const type = dl.headers.get('content-type') || 'video/mp4'
    const buffer = Buffer.from(await dl.arrayBuffer())
    if (buffer.length < 5000) throw new Error('Veo returned an empty video')
    return { buffer, mimeType: type, provider: 'veo', durationSeconds }
  }
  throw new Error('Veo generation timed out')
}

/* ------------------------------------------------------------------ *
 * Main entry point — tries configured providers in order, falls back to
 * ffmpeg still-frame zoom/pan (returns null so renderer handles it).
 * ------------------------------------------------------------------ */

const PROVIDER_PRIORITY = ['veo', 'runway', 'luma', 'kling']

function providerOrder(preferredProvider = '') {
  const envPref = (process.env.VIDEO_PROVIDER || '').trim().toLowerCase()
  const first = (preferredProvider || envPref || '').trim().toLowerCase()
  if (!first || first === 'none' || first === 'ffmpeg' || first === 'free') return []
  return [first, ...PROVIDER_PRIORITY.filter((p) => p !== first)]
}

export async function animateImage({
  imageBuffer,
  mimeType,
  prompt,
  duration = 5,
  aspect = '9:16',
  preferredProvider = '',
}) {
  const providers = providerOrder(preferredProvider)
  const maxAnimated = Number(process.env.MAX_ANIMATED_SCENES || '4')
  if (Number.isFinite(maxAnimated) && maxAnimated <= 0) return null

  const errors = []
  for (const provider of providers) {
    try {
      if (provider === 'veo') {
        const result = await veoImageToVideo({ imageBuffer, mimeType, prompt, duration, aspect })
        return { ...result, provider: 'veo' }
      }
      if (provider === 'runway') {
        const result = await runwayImageToVideo({ imageBuffer, mimeType, prompt, duration, aspect })
        return { ...result, provider: 'runway' }
      }
      if (provider === 'luma') {
        const result = await lumaImageToVideo({ imageBuffer, mimeType, prompt, duration, aspect })
        return { ...result, provider: 'luma' }
      }
      if (provider === 'kling') {
        const result = await klingImageToVideo({ imageBuffer, mimeType, prompt, duration, aspect })
        return { ...result, provider: 'kling' }
      }
    } catch (err) {
      errors.push(`${provider}: ${err.message}`)
      if (isQuotaOrRateError(err.message)) continue
    }
  }

  // No provider configured or all failed -> return null so caller uses ffmpeg fallback
  return null
}

export { isQuotaOrRateError }

export function configuredProviders() {
  const configured = []
  if (process.env.GEMINI_API_KEY) configured.push('veo')
  if (process.env.RUNWAYML_API_SECRET) configured.push('runway')
  if (process.env.LUMA_API_KEY) configured.push('luma')
  if (process.env.KLINGAI_API_KEY) configured.push('kling')
  return configured
}
