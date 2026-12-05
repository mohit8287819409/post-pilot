import { pb, pbAdminFetch } from '../pb.js'
import { mimeFor, VIDEO_EXT } from '../media.js'
import { getPlatformCreds } from '../platformCreds.js'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'

export function youtubeConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

async function resolveGoogleCreds(account) {
  const creds = await getPlatformCreds(account?.user, 'youtube')
  const client_id = creds?.client_id || process.env.GOOGLE_CLIENT_ID || ''
  const client_secret = creds?.client_secret || process.env.GOOGLE_CLIENT_SECRET || ''
  if (!client_id || !client_secret) throw new Error('YouTube app credentials missing. Add your Google Client ID/Secret in Accounts setup.')
  return { client_id, client_secret }
}

export async function refreshGoogleToken(account) {
  if (!account.refresh_token) throw new Error('YouTube refresh token missing. Reconnect the account.')
  const { client_id, client_secret } = await resolveGoogleCreds(account)
  const body = new URLSearchParams({
    client_id,
    client_secret,
    refresh_token: account.refresh_token,
    grant_type: 'refresh_token',
  })
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error_description || 'Could not refresh Google token')
  const expiresAt = new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString()
  await pb.collection('social_accounts').update(account.id, {
    access_token: data.access_token,
    expires_at: expiresAt,
    status: 'connected',
  })
  account.access_token = data.access_token
  account.expires_at = expiresAt
  return data.access_token
}

export async function accessToken(account) {
  const expires = account.expires_at ? new Date(account.expires_at).getTime() : 0
  if (account.access_token && expires > Date.now() + 60_000) return account.access_token
  return refreshGoogleToken(account)
}

export async function downloadPostMedia(post, filename) {
  const res = await pbAdminFetch(
    `/api/files/${post.collectionId}/${post.id}/${encodeURIComponent(filename)}`,
  )
  if (!res.ok) throw new Error(`Could not read media file "${filename}" from storage`)
  return Buffer.from(await res.arrayBuffer())
}

export const youtube = {
  id: 'youtube',
  configured: youtubeConfigured,
  async publish({ post, account }) {
    await resolveGoogleCreds(account)
    const files = post.media || []
    const filename = files.find((f) => VIDEO_EXT.test(f))
    if (!filename) throw new Error('YouTube needs a video file (MP4, MOV, WEBM or MKV).')

    const token = await accessToken(account)
    const buffer = await downloadPostMedia(post, filename)
    if (buffer.length > 250 * 1024 * 1024) {
      throw new Error('Video is larger than 250 MB. Compress it or upload directly on YouTube.')
    }

    const firstLine = (post.content || post.title || 'New video').split('\n')[0]
    const title = (post.title || firstLine).slice(0, 100)
    const description = (post.content || '').slice(0, 5000)
    const mime = mimeFor(filename)
    const privacy = post.visibility || process.env.YOUTUBE_PRIVACY || 'public'

    const init = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mime,
          'X-Upload-Content-Length': String(buffer.length),
        },
        body: JSON.stringify({
          snippet: {
            title: title || 'New video',
            description,
            categoryId: '22',
          },
          status: {
            privacyStatus: privacy,
            selfDeclaredMadeForKids: false,
          },
        }),
      },
    )

    if (!init.ok) {
      const error = await init.json().catch(() => ({}))
      throw new Error(error?.error?.message || `YouTube upload start failed (${init.status})`)
    }

    const uploadUrl = init.headers.get('location')
    if (!uploadUrl) throw new Error('YouTube did not return an upload URL')

    const upload = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': mime,
        'Content-Length': String(buffer.length),
      },
      body: buffer,
    })
    const video = await upload.json().catch(() => ({}))
    if (!upload.ok) {
      throw new Error(video?.error?.message || `YouTube upload failed (${upload.status})`)
    }

    return {
      remoteId: video.id,
      remoteUrl: `https://www.youtube.com/watch?v=${video.id}`,
      payload: { title, privacy },
    }
  },

  async remove({ account, target }) {
    const videoId = target?.remote_id
    if (!videoId) return { ok: false, reason: 'No remote video id stored' }
    const token = await accessToken(account)
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
    )
    if (!res.ok) {
      const error = await res.json().catch(() => ({}))
      throw new Error(error?.error?.message || `Could not delete YouTube video (${res.status})`)
    }
    return { ok: true }
  },
}
