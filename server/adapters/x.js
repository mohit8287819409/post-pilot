import { getPlatformCreds } from '../platformCreds.js'

const API_URL = 'https://api.x.com/2'
const UPLOAD_URL = 'https://api.x.com/2/media/upload'

export function xConfigured() {
  return Boolean(process.env.X_CLIENT_ID && process.env.X_CLIENT_SECRET)
}

async function resolveXCreds(account) {
  const creds = await getPlatformCreds(account?.user, 'x')
  const client_id = creds?.client_id || process.env.X_CLIENT_ID || ''
  const client_secret = creds?.client_secret || process.env.X_CLIENT_SECRET || ''
  if (!client_id || !client_secret) throw new Error('X app credentials missing. Add your X Client ID/Secret in Accounts setup.')
  return { client_id, client_secret }
}

async function refreshToken(account) {
  if (!account.refresh_token) throw new Error('X refresh token missing. Reconnect the account.')
  const { client_id, client_secret } = await resolveXCreds(account)
  const res = await fetch('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${client_id}:${client_secret}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      refresh_token: account.refresh_token,
      grant_type: 'refresh_token',
      client_id,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.detail || data?.error_description || 'Could not refresh the X token')
  return data.access_token
}

async function accessToken(account) {
  const expires = account.expires_at ? new Date(account.expires_at).getTime() : 0
  if (account.access_token && expires > Date.now() + 60_000) return account.access_token
  return refreshToken(account)
}

async function uploadMedia(token, buffer, mime) {
  const res = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mime || 'video/mp4',
    },
    body: buffer,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.detail || data?.title || 'X media upload failed')
  return data.id || data.media_id_string
}

export const x = {
  id: 'x',
  configured: xConfigured,
  async publish({ post, account }) {
    await resolveXCreds(account)
    const token = await accessToken(account)
    const text = (post.content || post.title || '').slice(0, 280)
    if (!text) throw new Error('X needs a caption of 280 characters or fewer.')

    const files = post.media || []
    const video = files.find((f) => /\.(mp4|mov|webm|mkv|m4v)$/i.test(f))
    const image = files.find((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))

    const body = { text }
    if (video || image) {
      const { downloadPostMedia } = await import('./youtube.js')
      const buffer = await downloadPostMedia(post, video || image)
      const mediaId = await uploadMedia(token, buffer, video ? 'video/mp4' : 'image/png')
      if (mediaId) body.media = { media_ids: [mediaId] }
    }

    const res = await fetch(`${API_URL}/tweets`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.detail || data?.title || 'X post failed')
    const id = data?.data?.id
    return {
      remoteId: id || '',
      remoteUrl: id ? `https://x.com/i/web/status/${id}` : 'https://x.com',
      payload: { media: Boolean(body.media) },
    }
  },
}
