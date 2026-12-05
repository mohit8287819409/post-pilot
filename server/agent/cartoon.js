import { CHARACTER_PRESETS } from './options.js'

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const POLLINATIONS_CLASSIC = 'https://image.pollinations.ai/prompt'
const POLLINATIONS_KEYED = 'https://gen.pollinations.ai/image'

const IMAGE_MODELS = [
  process.env.GEMINI_IMAGE_MODEL,
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
].filter(Boolean)

export function characterPresetById(id) {
  return CHARACTER_PRESETS.find((preset) => preset.id === id) || CHARACTER_PRESETS[0]
}

/**
 * Builds the character + style description that is sent with every scene so
 * the same character keeps appearing in the whole video.
 */
export function characterSheet({ characterPreset = 'cute-baby', characterPrompt = '' } = {}) {
  const preset = characterPresetById(characterPreset)
  const custom = String(characterPrompt || '').trim()
  if (custom) {
    return `${custom}. Keep the exact same character design, colours and proportions in every scene, cartoon style, bright saturated colours, soft studio lighting, plain simple background, no text, no watermark, no logo.`
  }
  return `${preset.prompt}. Keep the exact same character design, colours and proportions in every scene, no text, no watermark, no logo.`
}

function imageAspect(aspect) {
  if (aspect === '1:1') return '1:1'
  if (aspect === '16:9') return '16:9'
  return '9:16'
}

function buildPrompt({ scene, sheet, aspect, index, total }) {
  const shot = String(scene.scenePrompt || scene.onScreen || scene.narration || 'funny reaction')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 420)
  return [
    'Create a single 3D cartoon animation still frame for a funny short video.',
    `CHARACTER (must stay identical in every frame): ${sheet}`,
    `SCENE ${index + 1} of ${total}: ${shot}`,
    'Rules: one character only, expressive face and body language, clean composition, centred subject, full body or upper body depending on the action, cinematic cartoon lighting, ultra clean background, absolutely no text, no captions, no subtitles, no watermark, no logo, no borders.',
    `Aspect ratio ${aspect}.`,
  ].join('\n')
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isQuotaError(message) {
  return /quota|rate limit|resource_exhausted|exceeded your current quota|free tier/i.test(message || '')
}

/* ------------------------------------------------------------------ *
 * Provider 1 — Gemini image models (best quality and consistency).
 * Uses the Interactions API when available because it can keep the
 * character through `previous_interaction_id`, then falls back to the
 * classic generateContent API.
 * ------------------------------------------------------------------ */

let geminiUnavailable = false

async function geminiInteractions({ prompt, reference, aspect, previousId }) {
  const input = [{ type: 'text', text: prompt }]
  if (reference?.buffer?.length) {
    input.push({
      type: 'image',
      mime_type: reference.mimeType || 'image/png',
      data: reference.buffer.toString('base64'),
    })
  }

  const body = {
    model: process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1',
    input,
    response_format: {
      type: 'image',
      mime_type: 'image/jpeg',
      aspect_ratio: imageAspect(aspect),
    },
  }
  if (previousId) body.previous_interaction_id = previousId

  const res = await fetch(`${GEMINI_BASE}/interactions`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': process.env.GEMINI_API_KEY,
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini image request failed (${res.status})`)
  }
  const image = data?.output_image || data?.outputImage
  if (!image?.data) throw new Error('Gemini returned no image')
  return {
    buffer: Buffer.from(image.data, 'base64'),
    mimeType: image.mime_type || image.mimeType || 'image/jpeg',
    interactionId: data?.id || data?.interaction?.id || '',
  }
}

async function geminiGenerateContent({ prompt, reference, aspect }) {
  const parts = []
  if (reference?.buffer?.length) {
    parts.push({
      inlineData: {
        mimeType: reference.mimeType || 'image/png',
        data: reference.buffer.toString('base64'),
      },
    })
  }
  parts.push({ text: prompt })

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: imageAspect(aspect) },
    },
  }

  const res = await fetch(`${GEMINI_BASE}/models/${IMAGE_MODELS[0]}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error?.message || `Image generation failed (${res.status})`)
  }
  const partsOut = data?.candidates?.[0]?.content?.parts || []
  for (const part of partsOut) {
    const inline = part.inlineData || part.inline_data
    if (inline?.data) {
      const buffer = Buffer.from(inline.data, 'base64')
      if (buffer.length > 1000) {
        return { buffer, mimeType: inline.mimeType || inline.mime_type || 'image/png', interactionId: '' }
      }
    }
  }
  throw new Error('Gemini returned no image')
}

/* ------------------------------------------------------------------ *
 * Provider 2 — Pollinations.
 * With a key it uses the modern API (bigger images, no logo, and image
 * to image so the character can be locked in). Without a key it falls
 * back to the free classic endpoint, which is rate limited to one image
 * every 45 seconds per IP.
 * ------------------------------------------------------------------ */

function pollinationsSize(aspect) {
  if (aspect === '1:1') return { width: 768, height: 768 }
  if (aspect === '16:9') return { width: 1024, height: 576 }
  return { width: 768, height: 1365 }
}

async function pollinationsKeyed({ prompt, reference, aspect }) {
  const key = process.env.POLLINATIONS_API_KEY
  const size = pollinationsSize(aspect)
  const params = new URLSearchParams({
    width: String(size.width),
    height: String(size.height),
    model: process.env.POLLINATIONS_MODEL || 'flux',
    nologo: 'true',
    key,
  })
  if (reference?.buffer?.length) {
    params.set(
      'image',
      `data:${reference.mimeType || 'image/png'};base64,${reference.buffer.toString('base64')}`,
    )
    params.set('model', process.env.POLLINATIONS_MODEL || 'kontext')
  }
  const url = `${POLLINATIONS_KEYED}/${encodeURIComponent(prompt)}?${params.toString()}`
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000) })
  const type = res.headers.get('content-type') || ''
  const buffer = Buffer.from(await res.arrayBuffer())
  if (!res.ok || !type.startsWith('image/')) {
    const message = buffer.toString('utf8').slice(0, 300)
    throw new Error(`Pollinations failed (${res.status}) ${message}`)
  }
  if (buffer.length < 2000) throw new Error('Pollinations returned an empty image')
  return { buffer, mimeType: type.includes('png') ? 'image/png' : 'image/jpeg', interactionId: '' }
}

let lastFreeRequestAt = 0
const FREE_TIER_GAP_MS = 48_000

async function pollinationsClassic({ prompt, aspect }) {
  const size = pollinationsSize(aspect)
  const url =
    `${POLLINATIONS_CLASSIC}/${encodeURIComponent(prompt)}` +
    `?width=${size.width}&height=${size.height}&nologo=true&seed=${process.env.POLLINATIONS_SEED || 42}`

  // The anonymous tier allows one image every 45 seconds per IP, so wait for
  // the slot instead of burning retries on 402 answers.
  const gap = Date.now() - lastFreeRequestAt
  if (gap < FREE_TIER_GAP_MS) await sleep(FREE_TIER_GAP_MS - gap)

  let lastError = null
  const deadline = Date.now() + 240_000
  for (let attempt = 1; attempt <= 8; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(180_000) })
    const type = res.headers.get('content-type') || ''
    const buffer = Buffer.from(await res.arrayBuffer())
    if (res.ok && type.startsWith('image/') && buffer.length > 2000) {
      lastFreeRequestAt = Date.now()
      return { buffer, mimeType: 'image/jpeg', interactionId: '' }
    }

    const body = buffer.toString('utf8').slice(0, 600)
    lastError = new Error(`Pollinations free tier is busy (${res.status})`)
    // The free tier tells us exactly when the next slot is free.
    const header = Number(res.headers.get('retry-after') || 0)
    const inBody = Number(body.match(/retry after (\d+)\s*s/i)?.[1] || 0)
    const wait = Math.max(header, inBody, 25) * 1000 + 3000
    if (attempt >= 8 || Date.now() + wait > deadline) break
    await sleep(wait)
  }
  throw lastError || new Error('Pollinations free tier did not answer')
}

/* ------------------------------------------------------------------ *
 * Scene drawing
 * ------------------------------------------------------------------ */

function pickProviders() {
  const providers = []
  if (process.env.GEMINI_API_KEY) providers.push('gemini')
  if (process.env.POLLINATIONS_API_KEY) providers.push('pollinations-key')
  providers.push('pollinations-free')
  return providers
}

async function drawWithProvider(provider, args) {
  if (provider === 'gemini') {
    try {
      return { provider, image: await geminiInteractions(args) }
    } catch (err) {
      if (isQuotaError(err.message)) {
        try {
          return { provider, image: await geminiGenerateContent(args) }
        } catch (err2) {
          if (isQuotaError(err2.message)) {
            geminiUnavailable = true
            throw new Error(err2.message)
          }
          throw err2
        }
      }
      throw err
    }
  }
  if (provider === 'pollinations-key') {
    return { provider, image: await pollinationsKeyed(args) }
  }
  return { provider, image: await pollinationsClassic(args) }
}

/**
 * Draws every scene of a cartoon video. The first scene is generated from the
 * character sheet and then reused as a reference so the character stays the
 * same across the whole video.
 */
export async function generateCartoonScenes({
  scenes = [],
  characterPreset = 'cute-baby',
  characterPrompt = '',
  aspect = '9:16',
  concurrency = 2,
  onProgress = () => {},
} = {}) {
  if (!scenes.length) return []
  if (!process.env.GEMINI_API_KEY && !process.env.POLLINATIONS_API_KEY) {
    throw new Error(
      'Cartoon drawing needs an image model. Add a Google AI Studio key with image quota (or set POLLINATIONS_API_KEY).',
    )
  }

  const sheet = characterSheet({ characterPreset, characterPrompt })
  const results = new Array(scenes.length).fill(null)
  const errors = []
  let reference = null
  let interactionId = ''
  let activeProvider = null
  const providers = pickProviders()

  const build = async (index, { required = false } = {}) => {
    const prompt = buildPrompt({ scene: scenes[index], sheet, aspect, index, total: scenes.length })
    let lastError = null

    for (const provider of providers) {
      if (provider === 'gemini' && geminiUnavailable) continue
      // One provider draws the whole video, otherwise the character would
      // change style halfway through.
      if (activeProvider && activeProvider !== provider) continue

      try {
        const result = await drawWithProvider(provider, {
          prompt,
          reference,
          aspect,
          previousId: provider === 'gemini' ? interactionId : '',
        })
        activeProvider = provider
        reference = result.image.buffer.length ? result.image : reference
        interactionId = result.image.interactionId || interactionId
        results[index] = { ...result.image, provider }
        onProgress({ scene: index + 1, total: scenes.length, provider })
        return
      } catch (err) {
        lastError = err
        if (provider === 'gemini' && isQuotaError(err.message)) {
          onProgress({ scene: index + 1, total: scenes.length, provider: 'fallback' })
          continue
        }
        break
      }
    }

    errors.push(`scene ${index + 1}: ${lastError?.message || 'image generation failed'}`)
    if (required) {
      throw new Error(`Could not draw the first cartoon scene — ${lastError?.message || 'unknown error'}`)
    }
    results[index] = null
    onProgress({ scene: index + 1, total: scenes.length, failed: true })
  }

  // The first scene becomes the character reference for every later scene, so
  // it has to succeed.
  await build(0, { required: true })

  const parallel = activeProvider === 'pollinations-free' ? 1 : Math.max(1, concurrency)
  let cursor = 1
  while (cursor < scenes.length) {
    const batch = []
    for (let i = 0; i < parallel && cursor < scenes.length; i++, cursor++) {
      batch.push(build(cursor))
    }
    await Promise.all(batch)
  }

  const drawn = results.filter((item) => item?.buffer?.length).length
  if (!drawn) throw new Error(`Cartoon drawing failed — ${errors.join(' | ')}`)

  return results.map((item, index) =>
    item?.buffer?.length
      ? {
          buffer: item.buffer,
          credit: `AI cartoon scene ${index + 1}`,
          mimeType: item.mimeType,
          provider: item.provider,
        }
      : null,
  )
}
