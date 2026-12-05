/**
 * Gemini image generation for cartoon scenes.
 * Uses the Interactions API (character consistency via previous_interaction_id)
 * with fallback to the classic generateContent API.
 */

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

const IMAGE_MODELS = [
  process.env.GEMINI_IMAGE_MODEL,
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
].filter(Boolean)

function imageAspect(aspect) {
  if (aspect === '1:1') return '1:1'
  if (aspect === '16:9') return '16:9'
  return '9:16'
}

function extractImage(data) {
  const parts = data?.candidates?.[0]?.content?.parts || []
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data
    if (inline?.data) {
      const buffer = Buffer.from(inline.data, 'base64')
      if (buffer.length > 1000) {
        return { buffer, mimeType: inline.mimeType || inline.mime_type || 'image/png' }
      }
    }
  }
  const finish = data?.candidates?.[0]?.finishReason || data?.candidates?.[0]?.finish_reason
  const blocked = data?.promptFeedback?.blockReason
  throw new Error(`Gemini returned no image${blocked ? ` (${blocked})` : finish ? ` (${finish})` : ''}`)
}

async function isQuotaError(message) {
  return /quota|rate limit|resource_exhausted|exceeded your current quota|free tier/i.test(message || '')
}

/**
 * Generate a single image via the Gemini Interactions API (best consistency).
 * Returns { buffer, mimeType, interactionId }.
 */
export async function generateImageGemini({ prompt, reference, aspect, previousId = '' }) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set')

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

/**
 * Generate a single image via the classic Gemini generateContent API.
 * Fallback when Interactions API is quota-limited.
 */
export async function generateImageGeminiClassic({ prompt, reference, aspect }) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set')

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

  const model = IMAGE_MODELS[0]
  const res = await fetch(`${GEMINI_BASE}/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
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
        return { buffer, mimeType: inline.mimeType || inline.mime_type || 'image/png' }
      }
    }
  }
  throw new Error('Gemini returned no image')
}
