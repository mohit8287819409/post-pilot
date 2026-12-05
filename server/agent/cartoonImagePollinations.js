/**
 * Pollinations image generation for cartoon scenes.
 * Free anonymous tier (rate-limited: 1 image per 45s per IP) or keyed tier.
 * Supports image-to-image via reference for character consistency.
 */

const POLLINATIONS_CLASSIC = 'https://image.pollinations.ai/prompt'
const POLLINATIONS_KEYED = 'https://gen.pollinations.ai/image'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pollinationsSize(aspect) {
  if (aspect === '1:1') return { width: 768, height: 768 }
  if (aspect === '16:9') return { width: 1024, height: 576 }
  return { width: 768, height: 1365 }
}

/**
 * Keyed Pollinations API (modern, bigger images, no logo, image-to-image).
 */
export async function generateImagePollinationsKeyed({ prompt, reference, aspect }) {
  const key = process.env.POLLINATIONS_API_KEY
  if (!key) throw new Error('POLLINATIONS_API_KEY not configured')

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
    throw new Error(`Pollinations keyed failed (${res.status}) ${message}`)
  }
  if (buffer.length < 2000) throw new Error('Pollinations keyed returned an empty image')
  return { buffer, mimeType: type.includes('png') ? 'image/png' : 'image/jpeg' }
}

let lastFreeRequestAt = 0
const FREE_TIER_GAP_MS = 48_000

/**
 * Free Pollinations Classic API — one image every 45 seconds per IP.
 */
export async function generateImagePollinations({ prompt, reference, aspect }) {
  // Reference images aren't supported by the classic GET endpoint, so we only
  // pass the prompt. Character consistency comes from the detailed prompt.
  const size = pollinationsSize(aspect)
  const url =
    `${POLLINATIONS_CLASSIC}/${encodeURIComponent(prompt)}` +
    `?width=${size.width}&height=${size.height}&nologo=true&seed=${process.env.POLLINATIONS_SEED || 42}`

  // Respect the free-tier pacing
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
      return { buffer, mimeType: 'image/jpeg' }
    }

    const body = buffer.toString('utf8').slice(0, 600)
    lastError = new Error(`Pollinations free tier is busy (${res.status})`)
    const header = Number(res.headers.get('retry-after') || 0)
    const inBody = Number(body.match(/retry after (\d+)\s*s/i)?.[1] || 0)
    const wait = Math.max(header, inBody, 25) * 1000 + 3000
    if (attempt >= 8 || Date.now() + wait > deadline) break
    await sleep(wait)
  }
  throw lastError || new Error('Pollinations free tier did not answer')
}
