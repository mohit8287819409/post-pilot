import { IMAGE_EXT, VIDEO_EXT } from '../media.js'

const graphVersion = () => process.env.META_GRAPH_VERSION || 'v21.0'

export function instagramConfigured() {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET)
}

async function graph(path, { method = 'GET', query = {}, body } = {}) {
  const params = new URLSearchParams({ ...query, access_token: body?.access_token || query.access_token })
  if (body?.access_token) delete body.access_token
  const url = `https://graph.facebook.com/${graphVersion()}/${path}?${params.toString()}`
  const res = await fetch(url, {
    method,
    ...(body
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) {
    const message = data?.error?.message || `Instagram API error (${res.status})`
    throw new Error(message)
  }
  return data
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitForContainer(containerId, token) {
  let last = 'IN_PROGRESS'
  for (let i = 0; i < 60; i++) {
    const data = await graph(containerId, {
      query: { fields: 'status_code,status', access_token: token },
    })
    last = data.status_code || data.status || last
    if (last === 'FINISHED') return
    if (last === 'ERROR' || last === 'EXPIRED') {
      throw new Error(`Instagram could not process this media (${last})`)
    }
    await sleep(3000)
  }
  throw new Error(`Instagram is still processing the media (${last}). Try again in a minute.`)
}

function publicMediaUrl(post, filename) {
  const base = (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')
  if (!/^https:\/\//i.test(base)) {
    throw new Error(
      'Instagram needs a public HTTPS media URL. Set PUBLIC_URL to your tunnel/domain (for example a cloudflared or ngrok URL) and try again.',
    )
  }
  return `${base}/api/media/${post.share_token}/${encodeURIComponent(filename)}`
}

export const instagram = {
  id: 'instagram',
  configured: instagramConfigured,
  async publish({ post, account }) {
    if (!instagramConfigured()) throw new Error('Meta API keys are not configured in .env')
    if (!account.access_token) throw new Error('Instagram account token missing. Reconnect the account.')
    if (!account.external_id) throw new Error('Instagram business account id missing. Reconnect the account.')

    const files = post.media || []
    const video = files.find((f) => VIDEO_EXT.test(f))
    const images = files.filter((f) => IMAGE_EXT.test(f))
    if (!video && !images.length) throw new Error('Instagram needs an image or a video.')

    const caption = (post.content || post.title || '').slice(0, 2200)
    const token = account.access_token
    const igId = account.external_id
    let containerId

    if (video) {
      const videoUrl = publicMediaUrl(post, video)
      const container = await graph(`${igId}/media`, {
        method: 'POST',
        body: {
          media_type: 'REELS',
          video_url: videoUrl,
          caption,
          share_to_feed: true,
          access_token: token,
        },
      })
      containerId = container.id
      await waitForContainer(containerId, token)
    } else if (images.length === 1) {
      const imageUrl = publicMediaUrl(post, images[0])
      const container = await graph(`${igId}/media`, {
        method: 'POST',
        body: { image_url: imageUrl, caption, access_token: token },
      })
      containerId = container.id
      await waitForContainer(containerId, token)
    } else {
      const children = []
      for (const image of images.slice(0, 10)) {
        const child = await graph(`${igId}/media`, {
          method: 'POST',
          body: {
            image_url: publicMediaUrl(post, image),
            is_carousel_item: true,
            access_token: token,
          },
        })
        children.push(child.id)
      }
      const container = await graph(`${igId}/media`, {
        method: 'POST',
        body: {
          media_type: 'CAROUSEL',
          children: children.join(','),
          caption,
          access_token: token,
        },
      })
      containerId = container.id
      await waitForContainer(containerId, token)
    }

    const published = await graph(`${igId}/media_publish`, {
      method: 'POST',
      body: { creation_id: containerId, access_token: token },
    })

    let url = `https://www.instagram.com/p/${published.id}/`
    try {
      const info = await graph(published.id, { query: { fields: 'permalink', access_token: token } })
      if (info.permalink) url = info.permalink
    } catch {
      // permalink is optional
    }

    return {
      remoteId: published.id,
      remoteUrl: url,
      payload: { containerId, type: video ? 'reel' : images.length > 1 ? 'carousel' : 'image' },
    }
  },
}
