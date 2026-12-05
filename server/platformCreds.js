import { pb } from './pb.js'

export const PLATFORMS_WITH_CREDS = ['youtube', 'instagram', 'facebook', 'x', 'telegram']

const ENV_MAP = {
  youtube: () => ({ client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: process.env.GOOGLE_CLIENT_SECRET || '' }),
  instagram: () => ({ client_id: process.env.META_APP_ID || '', client_secret: process.env.META_APP_SECRET || '' }),
  facebook: () => ({ client_id: process.env.META_APP_ID || '', client_secret: process.env.META_APP_SECRET || '' }),
  x: () => ({ client_id: process.env.X_CLIENT_ID || '', client_secret: process.env.X_CLIENT_SECRET || '' }),
  telegram: () => ({ bot_token: '' }),
}

function clean(v) {
  return typeof v === 'string' ? v.trim() : ''
}

function hasValues(platform, creds) {
  if (!creds) return false
  if (platform === 'telegram') return Boolean(clean(creds.bot_token))
  return Boolean(clean(creds.client_id) && clean(creds.client_secret))
}

export function maskSecret(value = '') {
  const v = clean(value)
  if (!v) return ''
  if (v.length <= 8) return '*'.repeat(v.length)
  return `${v.slice(0, 4)}${'*'.repeat(Math.min(12, v.length - 8))}${v.slice(-4)}`
}

export async function getPlatformCreds(userId, platform) {
  if (!userId || !PLATFORMS_WITH_CREDS.includes(platform)) return null
  try {
    const rows = await pb.collection('platform_credentials').getFullList({
      filter: pb.filter('user = {:user} && platform = {:platform}', { user: userId, platform }),
    })
    const row = rows[0]
    if (row) {
      const creds = {
        id: row.id,
        client_id: clean(row.client_id),
        client_secret: clean(row.client_secret),
        bot_token: clean(row.bot_token),
        meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
        source: 'user',
      }
      if (hasValues(platform, creds)) return creds
    }
  } catch {
    // collection may not exist yet / no record
  }
  // Env fallback (owner / legacy). Useful for existing self-hosted single-user setups.
  const env = ENV_MAP[platform]?.() || {}
  if (hasValues(platform, env)) return { ...env, source: 'env' }
  return null
}

export async function platformConfiguredForUser(platform, userId) {
  if (platform === 'telegram') return true // telegram uses per-account bot token at connect time
  const creds = await getPlatformCreds(userId, platform)
  return hasValues(platform, creds)
}

export async function listPlatformCreds(userId) {
  const out = {}
  for (const p of PLATFORMS_WITH_CREDS) out[p] = { configured: false, source: null, client_id: '', has_secret: false }
  try {
    const rows = await pb.collection('platform_credentials').getFullList({
      filter: pb.filter('user = {:user}', { user: userId }),
    })
    for (const row of rows) {
      const p = row.platform
      if (!PLATFORMS_WITH_CREDS.includes(p)) continue
      const creds = {
        client_id: clean(row.client_id),
        client_secret: clean(row.client_secret),
        bot_token: clean(row.bot_token),
      }
      out[p] = {
        configured: hasValues(p, creds),
        source: 'user',
        client_id: p === 'telegram' ? '' : maskSecret(creds.client_id),
        has_secret: p === 'telegram' ? Boolean(creds.bot_token) : Boolean(creds.client_secret),
        has_bot_token: Boolean(creds.bot_token),
      }
    }
  } catch {
    // ignore
  }
  // Mark env fallback as configured (but don't expose secret)
  for (const p of PLATFORMS_WITH_CREDS) {
    if (out[p].configured) continue
    const env = ENV_MAP[p]?.() || {}
    if (hasValues(p, env)) {
      out[p] = {
        configured: true,
        source: 'env',
        client_id: p === 'telegram' ? '' : maskSecret(env.client_id),
        has_secret: p === 'telegram' ? false : Boolean(env.client_secret),
        has_bot_token: false,
      }
    }
  }
  return out
}

async function upsertOne(userId, platform, input) {
  const payload = {
    user: userId,
    platform,
    client_id: clean(input.client_id),
    client_secret: clean(input.client_secret),
    bot_token: clean(input.bot_token),
    meta: input.meta && typeof input.meta === 'object' ? input.meta : {},
  }
  const existing = await pb.collection('platform_credentials').getFullList({
    filter: pb.filter('user = {:user} && platform = {:platform}', { user: userId, platform }),
  }).catch(() => [])
  const row = existing[0]
  if (row) {
    if (!payload.client_secret && row.client_secret) payload.client_secret = row.client_secret
    if (!payload.bot_token && row.bot_token) payload.bot_token = row.bot_token
    if (!payload.client_id && row.client_id) payload.client_id = row.client_id
    return pb.collection('platform_credentials').update(row.id, payload)
  }
  // Don't create empty records
  if (!hasValues(platform, payload) && !payload.client_id && !payload.client_secret && !payload.bot_token) return null
  return pb.collection('platform_credentials').create(payload)
}

export async function upsertPlatformCreds(userId, platform, input) {
  if (!PLATFORMS_WITH_CREDS.includes(platform)) throw new Error('Unsupported platform')
  const saved = await upsertOne(userId, platform, input)
  // Meta app is shared by Facebook + Instagram.
  if (platform === 'facebook' || platform === 'instagram') {
    const other = platform === 'facebook' ? 'instagram' : 'facebook'
    await upsertOne(userId, other, input)
  }
  return saved
}

export async function deletePlatformCreds(userId, platform) {
  const targets = (platform === 'facebook' || platform === 'instagram') ? ['facebook', 'instagram'] : [platform]
  for (const p of targets) {
    const rows = await pb.collection('platform_credentials').getFullList({
      filter: pb.filter('user = {:user} && platform = {:platform}', { user: userId, platform: p }),
    }).catch(() => [])
    for (const row of rows) await pb.collection('platform_credentials').delete(row.id)
  }
  return { ok: true }
}
