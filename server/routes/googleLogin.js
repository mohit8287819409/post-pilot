import express from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { pb } from '../pb.js'
import { signState, verifyState } from '../state.js'

export const googleLoginRouter = express.Router()

const appUrl = () => (process.env.APP_URL || 'http://localhost:5174').replace(/\/$/, '')
const publicUrl = () => (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')
const redirectUri = `${publicUrl()}/api/auth/google/callback`

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || ''

// In-memory rate limiter per IP: max 6 requests per 60 seconds on auth endpoints.
const rateMap = new Map()
function rateLimit(ip, limit = 6, windowMs = 60 * 1000) {
  const now = Date.now()
  const entry = rateMap.get(ip) || { count: 0, reset: now + windowMs }
  if (now > entry.reset) return true
  if (entry.count >= limit) return false
  entry.count++
  rateMap.set(ip, entry)
  return true
}

function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown'
}

// One-time exchange codes stored server-side for 60 seconds.
const exchangeStore = new Map()
function createExchangeCode(payload) {
  const code = randomBytes(24).toString('base64url')
  exchangeStore.set(code, { payload, expires: Date.now() + 60 * 1000, used: false })
  return code
}
function consumeExchangeCode(code) {
  const entry = exchangeStore.get(code)
  if (!entry || entry.used || entry.expires < Date.now()) return null
  exchangeStore.delete(code)
  entry.used = true
  return entry.payload
}
setInterval(() => {
  const now = Date.now()
  for (const [code, entry] of exchangeStore) {
    if (entry.expires < now) exchangeStore.delete(code)
  }
}, 30 * 1000)

function isConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET && CLIENT_ID.includes('.'))
}

googleLoginRouter.get('/start', (req, res) => {
  const ip = clientIp(req)
  if (!rateLimit(ip)) {
    return res.status(429).json({ error: 'Too many requests. Try again in a minute.' })
  }
  if (!isConfigured()) {
    return res.status(503).json({ error: 'Google login is not configured on this server.' })
  }

  const state = signState({ action: 'google-login', exp: Date.now() + 10 * 60 * 1000 })
  const codeVerifier = randomBytes(48).toString('base64url')

  res.cookie('pp_google_pkce', JSON.stringify({ codeVerifier, state, expires: Date.now() + 10 * 60 * 1000 }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
    path: '/api/auth/google/callback',
  })

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
    code_challenge_method: 'S256',
  })

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
})

googleLoginRouter.get('/callback', async (req, res) => {
  const ip = clientIp(req)
  if (!rateLimit(ip)) {
    return res.redirect(`${appUrl()}/login?error=rate_limited`)
  }
  if (!isConfigured()) {
    return res.redirect(`${appUrl()}/login?error=not_configured`)
  }

  const { code, state, error, error_description: errorDescription } = req.query
  if (error) {
    return res.redirect(`${appUrl()}/login?error=${encodeURIComponent(String(error_description || error))}`)
  }
  if (!code || typeof code !== 'string') {
    return res.redirect(`${appUrl()}/login?error=missing_code`)
  }

  const payload = verifyState(String(state || ''))
  if (!payload || payload.action !== 'google-login') {
    return res.redirect(`${appUrl()}/login?error=invalid_state`)
  }

  // Verify PKCE from httpOnly cookie
  let codeVerifier = ''
  try {
    const cookie = req.cookies?.pp_google_pkce
    if (cookie) {
      const parsed = JSON.parse(cookie)
      if (parsed.state === state && parsed.expires > Date.now()) {
        codeVerifier = parsed.codeVerifier
      }
    }
  } catch {}
  res.clearCookie('pp_google_pkce', { path: '/api/auth/google/callback' })

  if (!codeVerifier) {
    return res.redirect(`${appUrl()}/login?error=invalid_pkce`)
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
    })
    const token = await tokenRes.json()
    if (!tokenRes.ok) throw new Error(token?.error_description || 'Google token exchange failed')
    if (!token.id_token) throw new Error('No ID token returned from Google')

    // Verify ID token
    const idToken = token.id_token
    const payloadParts = idToken.split('.')
    if (payloadParts.length < 2) throw new Error('Malformed ID token')
    let idPayload
    try {
      const padded = payloadParts[1] + '=='.repeat((4 - (payloadParts[1].length % 4)) % 4)
      idPayload = JSON.parse(Buffer.from(padded, 'base64url').toString('utf8'))
    } catch {
      throw new Error('Could not decode ID token')
    }

    const nowSec = Math.floor(Date.now() / 1000)
    if (idPayload.iss !== 'https://accounts.google.com' && idPayload.iss !== 'accounts.google.com') {
      throw new Error('Invalid ID token issuer')
    }
    if (idPayload.aud !== CLIENT_ID) throw new Error('Invalid ID token audience')
    if (idPayload.exp && idPayload.exp < nowSec) throw new Error('ID token expired')
    if (idPayload.email_verified !== true) throw new Error('Google email is not verified')

    const email = String(idPayload.email || '').toLowerCase().trim()
    if (!email) throw new Error('No email in Google ID token')

    // Find or create PocketBase user
    const admin = await (await import('../pb.js')).asAdmin()
    let user = null
    const existing = await admin.collection('users').getFirstListItem(`email = {:email}`, { email }).catch(() => null)
    if (existing) {
      user = existing
      const currentGoogleId = String(user.google_id || '')
      const googleId = String(idPayload.sub || '')
      if (!currentGoogleId) {
        await admin.collection('users').update(user.id, { google_id })
      } else if (currentGoogleId !== googleId) {
        throw new Error('This Google account is linked to a different PostPilot account.')
      }
    } else {
      const randomPassword = randomBytes(24).toString('base64url')
      user = await admin.collection('users').create({
        email,
        password: randomPassword,
        passwordConfirm: randomPassword,
        emailVisibility: true,
        verified: true,
        name: idPayload.name || idPayload.given_name || email.split('@')[0],
        avatar: idPayload.picture || '',
        google_id: String(idPayload.sub || ''),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
    }

    // Mint PocketBase token via superuser impersonate
    const impersonateRes = await fetch(
      `${process.env.PB_URL || 'http://127.0.0.1:8090'}/api/collections/users/impersonate/${user.id}`,
      { method: 'POST' }
    )
    if (!impersonateRes.ok) throw new Error('Could not issue session token')
    const impersonate = await impersonateRes.json()
    const pbToken = impersonate.token

    // Store one-time exchange code
    const exchangeCode = createExchangeCode({ userId: user.id, email: user.email, name: user.name })

    res.redirect(`${appUrl()}/login?google_code=${encodeURIComponent(exchangeCode)}`)
  } catch (err) {
    res.redirect(`${appUrl()}/login?error=${encodeURIComponent(err.message || 'Google login failed')}`)
  }
})

googleLoginRouter.post('/exchange', async (req, res) => {
  const ip = clientIp(req)
  if (!rateLimit(ip)) {
    return res.status(429).json({ error: 'Too many requests. Try again in a minute.' })
  }
  const { code } = req.body || {}
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ error: 'Missing exchange code' })
  }

  const payload = consumeExchangeCode(code)
  if (!payload) {
    return res.status(400).json({ error: 'Invalid or expired exchange code' })
  }

  const admin = await (await import('../pb.js')).asAdmin()
  const impersonateRes = await fetch(
    `${process.env.PB_URL || 'http://127.0.0.1:8090'}/api/collections/users/impersonate/${payload.userId}`,
    { method: 'POST' }
  )
  if (!impersonateRes.ok) throw new Error('Could not issue session token')
  const impersonate = await impersonateRes.json()

  const user = await admin.collection('users').getOne(payload.userId)
  res.json({
    token: impersonate.token,
    record: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      plan: user.plan,
      plan_status: user.plan_status,
      is_admin: Boolean(user.is_admin),
    },
  })
})
