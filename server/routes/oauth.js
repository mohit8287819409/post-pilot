import express from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { pb } from '../pb.js'
import { requireUser } from '../auth.js'
import { signState, verifyState } from '../state.js'
import { getPlatformCreds, platformConfiguredForUser } from '../platformCreds.js'

export const oauthRouter = express.Router()

const appUrl = () => (process.env.APP_URL || 'http://localhost:5174').replace(/\/$/, '')
const publicUrl = () => (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')
const redirectUri = (platform) => `${publicUrl()}/api/oauth/${platform}/callback`

// PKCE verifiers for the X (Twitter) OAuth 2.0 flow, kept in memory for the
// short window between the authorize redirect and the callback.
const pkceStore = new Map()

function base64url(buffer) {
  return Buffer.from(buffer).toString('base64url')
}

function metaVersion() {
  return process.env.META_GRAPH_VERSION || 'v21.0'
}

oauthRouter.get('/:platform/url', requireUser, async (req, res) => {
  const { platform } = req.params
  if (!['youtube', 'instagram', 'facebook', 'x'].includes(platform)) {
    return res.status(400).json({ error: 'Unsupported platform' })
  }

  const creds = await getPlatformCreds(req.user.id, platform)
  const configured = await platformConfiguredForUser(platform, req.user.id)
  if (!configured || !creds) {
    return res.status(400).json({
      error:
        platform === 'youtube'
          ? 'Add your Google Client ID and Client Secret in Accounts setup first.'
          : platform === 'x'
            ? 'Add your X Client ID and Client Secret in Accounts setup first.'
            : 'Add your Meta App ID and App Secret in Accounts setup first.',
    })
  }

  const state = signState({ userId: req.user.id, platform })
  let url
  if (platform === 'youtube') {
    const params = new URLSearchParams({
      client_id: creds.client_id,
      redirect_uri: redirectUri('youtube'),
      response_type: 'code',
      scope:
        'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl',
      access_type: 'offline',
      prompt: 'consent',
      state,
    })
    url = `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  } else if (platform === 'x') {
    const verifier = base64url(randomBytes(48))
    const challenge = base64url(createHash('sha256').update(verifier).digest())
    pkceStore.set(state, { verifier, expires: Date.now() + 10 * 60 * 1000 })
    const params = new URLSearchParams({
      client_id: creds.client_id,
      redirect_uri: redirectUri('x'),
      response_type: 'code',
      scope: 'tweet.read tweet.write users.read offline.access',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })
    url = `https://twitter.com/i/oauth2/authorize?${params}`
  } else {
    const scopes =
      platform === 'facebook'
        ? 'pages_show_list,pages_read_engagement,pages_manage_posts,business_management'
        : 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management'
    const params = new URLSearchParams({
      client_id: creds.client_id,
      redirect_uri: redirectUri(platform),
      response_type: 'code',
      state,
      scope: scopes,
    })
    url = `https://www.facebook.com/${metaVersion()}/dialog/oauth?${params}`
  }

  res.json({ url })
})

oauthRouter.get('/:platform/callback', async (req, res) => {
  const { platform } = req.params
  const { code, state, error, error_description: errorDescription } = req.query
  const redirect = (query) => res.redirect(`${appUrl()}/accounts?${new URLSearchParams(query)}`)

  if (error) return redirect({ error: String(errorDescription || error) })
  if (!code || typeof code !== 'string') return redirect({ error: 'Missing authorization code' })

  const payload = verifyState(String(state || ''))
  if (!payload || payload.platform !== platform) return redirect({ error: 'Invalid or expired login state' })

  try {
    const creds = await getPlatformCreds(payload.userId, platform)
    if (!creds) throw new Error('Platform credentials not found. Save your app keys in Accounts setup and try again.')

    if (platform === 'youtube') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: creds.client_id,
          client_secret: creds.client_secret,
          redirect_uri: redirectUri('youtube'),
          grant_type: 'authorization_code',
        }),
      })
      const token = await tokenRes.json()
      if (!tokenRes.ok) throw new Error(token.error_description || 'Google token exchange failed')

      const channelRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
        { headers: { Authorization: `Bearer ${token.access_token}` } },
      )
      const channel = await channelRes.json()
      if (!channelRes.ok) throw new Error(channel?.error?.message || 'Could not read YouTube channel')
      const item = channel.items?.[0]
      if (!item) throw new Error('No YouTube channel found on this Google account')

      const expiresAt = new Date(Date.now() + (token.expires_in || 3600) * 1000).toISOString()
      const data = {
        user: payload.userId,
        platform: 'youtube',
        external_id: item.id,
        account_name: item.snippet?.title || 'YouTube channel',
        avatar_url: item.snippet?.thumbnails?.default?.url || '',
        access_token: token.access_token,
        refresh_token: token.refresh_token || '',
        expires_at: expiresAt,
        scopes: token.scope || '',
        status: 'connected',
        demo: false,
        meta: { customUrl: item.snippet?.customUrl || '' },
      }
      await upsertAccount(payload.userId, 'youtube', item.id, data)
      return redirect({ connected: 'youtube', name: data.account_name })
    }

    if (platform === 'instagram') {
      const version = metaVersion()
      const shortRes = await fetch(
        `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
          client_id: creds.client_id,
          client_secret: creds.client_secret,
          redirect_uri: redirectUri('instagram'),
          code,
        })}`,
      )
      const short = await shortRes.json()
      if (!shortRes.ok) throw new Error(short?.error?.message || 'Meta token exchange failed')

      const longRes = await fetch(
        `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: creds.client_id,
          client_secret: creds.client_secret,
          fb_exchange_token: short.access_token,
        })}`,
      )
      const long = await longRes.json()
      if (!longRes.ok) throw new Error(long?.error?.message || 'Meta long-lived token failed')

      const pagesRes = await fetch(
        `https://graph.facebook.com/${version}/me/accounts?${new URLSearchParams({
          fields: 'id,name,access_token,instagram_business_account{id,username,profile_picture_url}',
          access_token: long.access_token,
          limit: '100',
        })}`,
      )
      const pages = await pagesRes.json()
      if (!pagesRes.ok) throw new Error(pages?.error?.message || 'Could not read Facebook pages')

      const page = (pages.data || []).find((p) => p.instagram_business_account?.id)
      if (!page) {
        throw new Error('No Instagram Business/Creator account linked to a Facebook Page was found.')
      }

      const ig = page.instagram_business_account
      const data = {
        user: payload.userId,
        platform: 'instagram',
        external_id: ig.id,
        account_name: ig.username ? `@${ig.username}` : page.name,
        avatar_url: ig.profile_picture_url || '',
        access_token: page.access_token,
        refresh_token: '',
        expires_at: '',
        scopes: 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement',
        status: 'connected',
        demo: false,
        meta: { pageId: page.id, pageName: page.name, username: ig.username || '' },
      }
      await upsertAccount(payload.userId, 'instagram', ig.id, data)
      return redirect({ connected: 'instagram', name: data.account_name })
    }

    if (platform === 'facebook') {
      const version = metaVersion()
      const tokenRes = await fetch(
        `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
          client_id: creds.client_id,
          client_secret: creds.client_secret,
          redirect_uri: redirectUri('facebook'),
          code,
        })}`,
      )
      const short = await tokenRes.json()
      if (!tokenRes.ok) throw new Error(short?.error?.message || 'Meta token exchange failed')

      const longRes = await fetch(
        `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: creds.client_id,
          client_secret: creds.client_secret,
          fb_exchange_token: short.access_token,
        })}`,
      )
      const long = await longRes.json()
      if (!longRes.ok) throw new Error(long?.error?.message || 'Meta long-lived token failed')

      const pagesRes = await fetch(
        `https://graph.facebook.com/${version}/me/accounts?${new URLSearchParams({
          fields: 'id,name,access_token,picture{url}',
          access_token: long.access_token,
          limit: '100',
        })}`,
      )
      const pages = await pagesRes.json()
      if (!pagesRes.ok) throw new Error(pages?.error?.message || 'Could not read Facebook pages')
      if (!pages.data?.length) throw new Error('No Facebook Pages were found for this account.')

      let connected = null
      for (const page of pages.data) {
        const data = {
          user: payload.userId,
          platform: 'facebook',
          external_id: page.id,
          account_name: page.name,
          avatar_url: page.picture?.data?.url || '',
          access_token: page.access_token,
          refresh_token: '',
          expires_at: '',
          scopes: 'pages_show_list,pages_read_engagement,pages_manage_posts',
          status: 'connected',
          demo: false,
          meta: { pageId: page.id, pageName: page.name },
        }
        await upsertAccount(payload.userId, 'facebook', page.id, data)
        if (!connected) connected = data
      }
      return redirect({ connected: 'facebook', name: connected.account_name })
    }

    if (platform === 'x') {
      const stored = pkceStore.get(String(state || ''))
      pkceStore.delete(String(state || ''))
      if (!stored || stored.expires < Date.now()) {
        throw new Error('The X login expired. Please try connecting again.')
      }

      const tokenRes = await fetch('https://api.x.com/2/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${Buffer.from(`${creds.client_id}:${creds.client_secret}`).toString('base64')}`,
        },
        body: new URLSearchParams({
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri('x'),
          code_verifier: stored.verifier,
          client_id: creds.client_id,
        }),
      })
      const token = await tokenRes.json().catch(() => ({}))
      if (!tokenRes.ok) throw new Error(token?.error_description || token?.detail || 'X token exchange failed')

      const meRes = await fetch('https://api.x.com/2/users/me?user.fields=profile_image_url,username,name', {
        headers: { Authorization: `Bearer ${token.access_token}` },
      })
      const me = await meRes.json().catch(() => ({}))
      if (!meRes.ok) throw new Error(me?.detail || 'Could not read your X profile')
      const profile = me?.data
      if (!profile?.id) throw new Error('No X account was returned for this login.')

      const expiresAt = token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : ''
      const data = {
        user: payload.userId,
        platform: 'x',
        external_id: profile.id,
        account_name: profile.username ? `@${profile.username}` : profile.name || 'X account',
        avatar_url: profile.profile_image_url || '',
        access_token: token.access_token || '',
        refresh_token: token.refresh_token || '',
        expires_at: expiresAt,
        scopes: token.scope || '',
        status: 'connected',
        demo: false,
        meta: { username: profile.username || '', name: profile.name || '' },
      }
      await upsertAccount(payload.userId, 'x', profile.id, data)
      return redirect({ connected: 'x', name: data.account_name })
    }

    return redirect({ error: 'Unsupported platform' })
  } catch (err) {
    console.error('[oauth]', platform, err)
    return redirect({ error: err?.message || 'Could not connect account' })
  }
})

async function upsertAccount(userId, platform, externalId, data) {
  const existing = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user} && platform = {:platform} && external_id = {:externalId}', {
      user: userId,
      platform,
      externalId,
    }),
  })

  if (existing.length) {
    await pb.collection('social_accounts').update(existing[0].id, data)
  } else {
    await pb.collection('social_accounts').create(data)
  }
}
