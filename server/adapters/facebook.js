const graphVersion = () => process.env.META_GRAPH_VERSION || 'v21.0'

export function facebookConfigured() {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET)
}

async function graph(path, { method = 'GET', query = {}, body } = {}) {
  const params = new URLSearchParams({ ...query })
  if (body?.access_token) {
    params.set('access_token', body.access_token)
    delete body.access_token
  }
  const url = `https://graph.facebook.com/${graphVersion()}/${path}?${params.toString()}`
  const res = await fetch(url, {
    method,
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) {
    throw new Error(data?.error?.message || `Facebook API error (${res.status})`)
  }
  return data
}

function publicMediaUrl(post, filename) {
  const base = (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')
  if (!/^https:\/\//i.test(base)) {
    throw new Error(
      'Facebook needs a public HTTPS media URL. Set PUBLIC_URL to your public domain or tunnel and try again.',
    )
  }
  return `${base}/api/media/${post.share_token}/${encodeURIComponent(filename)}`
}

export const facebook = {
  id: 'facebook',
  configured: facebookConfigured,
  async publish({ post, account }) {
    if (!facebookConfigured()) throw new Error('Meta API keys are not configured in .env')
    if (!account.access_token) throw new Error('Facebook page token missing. Reconnect the account.')
    const pageId = account.external_id
    if (!pageId) throw new Error('Facebook page id missing. Reconnect the account.')

    const token = account.access_token
    const message = (post.content || post.title || '').slice(0, 5000)
    const files = post.media || []
    const video = files.find((f) => /\.(mp4|mov|webm|mkv|m4v)$/i.test(f))
    const image = files.find((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))

    let result
    if (video) {
      result = await graph(`${pageId}/videos`, {
        method: 'POST',
        body: {
          file_url: publicMediaUrl(post, video),
          description: message,
          access_token: token,
        },
      })
    } else if (image) {
      result = await graph(`${pageId}/photos`, {
        method: 'POST',
        body: {
          url: publicMediaUrl(post, image),
          caption: message,
          published: true,
          access_token: token,
        },
      })
    } else {
      result = await graph(`${pageId}/feed`, {
        method: 'POST',
        body: { message, access_token: token },
      })
    }

    const id = result.id || result.post_id
    return {
      remoteId: id || '',
      remoteUrl: id ? `https://www.facebook.com/${id}` : `https://www.facebook.com/${pageId}`,
      payload: { pageId, type: video ? 'video' : image ? 'photo' : 'text' },
    }
  },
}
