import { pb } from './pb.js'
import { mock } from './adapters/mock.js'
import { youtube, youtubeConfigured } from './adapters/youtube.js'
import { instagram, instagramConfigured } from './adapters/instagram.js'
import { facebook, facebookConfigured } from './adapters/facebook.js'
import { x, xConfigured } from './adapters/x.js'
import { telegram, telegramConfigured } from './adapters/telegram.js'
import { platformConfiguredForUser } from './platformCreds.js'

export const PLATFORMS = ['youtube', 'instagram', 'facebook', 'x', 'telegram']

export const PLATFORM_META = {
  youtube: { label: 'YouTube', color: '#ff0033', configured: youtubeConfigured },
  instagram: { label: 'Instagram', color: '#e1306c', configured: instagramConfigured },
  facebook: { label: 'Facebook', color: '#1877f2', configured: facebookConfigured },
  x: { label: 'X (Twitter)', color: '#111111', configured: xConfigured },
  telegram: { label: 'Telegram', color: '#2aabee', configured: telegramConfigured },
}

export function platformConfigured(platform) {
  return Boolean(PLATFORM_META[platform]?.configured?.())
}

export async function logActivity(userId, kind, message, meta = {}) {
  try {
    await pb.collection('activity').create({ user: userId, kind, message, meta })
  } catch {
    // activity is best-effort
  }
}

async function adapterFor(platform, account, userId) {
  if (account?.demo) return mock
  if (platform === 'telegram') return telegram

  // Prefer per-user credentials (public website mode), fall back to env (self-hosted legacy).
  const userConfigured = await platformConfiguredForUser(platform, userId || account?.user)
  const globalConfigured = Boolean(PLATFORM_META[platform]?.configured?.())
  const configured = userConfigured || globalConfigured

  if (platform === 'youtube') return configured ? youtube : process.env.DEMO_MODE === 'false' ? null : mock
  if (platform === 'instagram') return configured ? instagram : process.env.DEMO_MODE === 'false' ? null : mock
  if (platform === 'facebook') return configured ? facebook : process.env.DEMO_MODE === 'false' ? null : mock
  if (platform === 'x') return configured ? x : process.env.DEMO_MODE === 'false' ? null : mock
  return process.env.DEMO_MODE === 'false' ? null : mock
}

export async function processPost(postId) {
  const post = await pb.collection('posts').getOne(postId)
  if (!post) return
  if (post.status === 'published') return

  await pb.collection('posts').update(post.id, { status: 'publishing', last_error: '' })

  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post}', { post: post.id }),
  })

  if (!targets.length) {
    await pb.collection('posts').update(post.id, {
      status: 'failed',
      last_error: 'No destination accounts were selected.',
    })
    return
  }

  let success = 0
  let failed = 0

  for (const target of targets) {
    if (target.status === 'published') {
      success++
      continue
    }

    try {
      const account = target.account
        ? await pb.collection('social_accounts').getOne(target.account)
        : null
      if (!account) throw new Error(`No connected ${target.platform} account. Reconnect it and retry.`)

      const adapter = await adapterFor(target.platform, account, post.user)
      if (!adapter) {
        throw new Error(
          `${PLATFORM_META[target.platform]?.label || target.platform} is not configured. Add its API keys in Accounts setup (or .env) first.`,
        )
      }

      await pb.collection('post_targets').update(target.id, {
        status: 'publishing',
        attempts: (target.attempts || 0) + 1,
        error: '',
      })

      const result = await adapter.publish({ post, target, account })

      await pb.collection('post_targets').update(target.id, {
        status: 'published',
        remote_id: result.remoteId || '',
        remote_url: result.remoteUrl || '',
        payload: result.payload || {},
        published_at: new Date().toISOString(),
        error: '',
      })
      success++
    } catch (err) {
      failed++
      const message = err?.message || 'Publishing failed'
      await pb.collection('post_targets').update(target.id, {
        status: 'failed',
        attempts: (target.attempts || 0) + 1,
        error: message.slice(0, 3900),
      })
    }
  }

  const status = failed === 0 ? 'published' : success > 0 ? 'partial' : 'failed'
  const lastError = failed
    ? `Some destinations failed (${failed}/${targets.length}). Open the post to see details.`
    : ''

  await pb.collection('posts').update(post.id, {
    status,
    published_at: success > 0 ? new Date().toISOString() : post.published_at || '',
    last_error: lastError,
  })

  await logActivity(
    post.user,
    status === 'published' ? 'post' : 'error',
    status === 'published'
      ? `Published: ${post.title || (post.content || 'Untitled post').slice(0, 60)}`
      : `Publishing issue on: ${post.title || (post.content || 'Untitled post').slice(0, 60)}`,
    { post: post.id, success, failed },
  )
}

export async function removeRemote(platform, target, account) {
  const adapter = await adapterFor(platform, account, account?.user)
  if (!adapter?.remove) return { ok: false, skipped: true }
  return adapter.remove({ target, account })
}

export async function prepareTargets(post, platforms) {
  const existing = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post}', { post: post.id }),
  })
  for (const target of existing) {
    await pb.collection('post_targets').delete(target.id)
  }

  const accounts = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user}', { user: post.user }),
  })

  const missing = []
  for (const platform of platforms) {
    const account = accounts.find((a) => a.platform === platform)
    if (!account) {
      missing.push(platform)
      continue
    }
    await pb.collection('post_targets').create({
      user: post.user,
      post: post.id,
      platform,
      account: account.id,
      status: 'pending',
      attempts: 0,
    })
  }

  if (missing.length) {
    const labels = missing.map((p) => PLATFORM_META[p]?.label || p).join(', ')
    const error = new Error(`Connect an account for: ${labels}`)
    error.status = 400
    throw error
  }
}
