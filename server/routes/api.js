import express from 'express'
import multer from 'multer'
import { pb, pbAdminFetch, PB_URL } from '../pb.js'
import { requireUser } from '../auth.js'
import { mediaToken } from '../state.js'
import { PLATFORMS, PLATFORM_META, logActivity, prepareTargets, processPost, removeRemote } from '../publish.js'
import { mimeFor, IMAGE_EXT, VIDEO_EXT } from '../media.js'
import { aiProviderInfo } from '../tools/captions.js'
import { oauthRouter } from './oauth.js'
import { googleLoginRouter } from './googleLogin.js'
import { toolsRouter } from './tools.js'
import { agentRouter } from './agent.js'
import { billingRouter } from './billing.js'
import { billingForUser, isAdmin } from '../plans.js'
import { listPlatformCreds, upsertPlatformCreds, deletePlatformCreds, platformConfiguredForUser, PLATFORMS_WITH_CREDS } from '../platformCreds.js'

export const api = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 300 * 1024 * 1024 },
})

const appUrl = () => (process.env.APP_URL || 'http://localhost:5174').replace(/\/$/, '')
const demoMode = () => process.env.DEMO_MODE !== 'false'

// Express 4 doesn't catch rejected promises. Wrap async handlers so a PocketBase
// hiccup becomes a 500 response instead of an unhandled rejection that kills the API.
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

api.use('/oauth', oauthRouter)
api.use('/auth/google', googleLoginRouter)
api.use('/tools', upload.single('file'), toolsRouter)
api.use('/agent', agentRouter)
api.use('/billing', billingRouter)

api.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }))
api.get('/auth/providers', (_req, res) => {
  const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CLIENT_ID.includes('.'))
  res.json({ google: googleConfigured })
})


api.get('/config', async (req, res) => {
  // Optional auth: when logged in, report per-user platform configuration.
  let userId = null
  const header = req.headers.authorization || ''
  const token = header.replace(/^Bearer\s+/i, '').trim()
  if (token) {
    try {
      const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
        method: 'POST',
        headers: { Authorization: token },
      })
      if (r.ok) {
        const data = await r.json()
        userId = data?.record?.id || null
      }
    } catch {}
  }

  let perUser = null
  if (userId) {
    try { perUser = await listPlatformCreds(userId) } catch {}
  }

  res.json({
    demoMode: demoMode(),
    appUrl: appUrl(),
    publicUrl: process.env.PUBLIC_URL || 'http://localhost:8787',
    aiProvider: aiProviderInfo(),
    billing: {
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    },
    platforms: Object.fromEntries(
      PLATFORMS.map((p) => [
        p,
        {
          label: PLATFORM_META[p].label,
          color: PLATFORM_META[p].color,
          configured: perUser?.[p]?.configured ?? Boolean(PLATFORM_META[p].configured?.()),
          configuredSource: perUser?.[p]?.source || (Boolean(PLATFORM_META[p].configured?.()) ? 'env' : null),
          supported: ['youtube', 'instagram', 'facebook', 'x', 'telegram'].includes(p),
        },
      ]),
    ),
  })
})

function sanitizeAccount(account) {
  const { access_token, refresh_token, ...safe } = account
  return safe
}

api.get('/me', requireUser, async (req, res) => {
  const [posts, accounts, billing] = await Promise.all([
    pb.collection('posts').getFullList({
      filter: pb.filter('user = {:user}', { user: req.user.id }),
    }),
    pb.collection('social_accounts').getFullList({
      filter: pb.filter('user = {:user}', { user: req.user.id }),
    }),
    billingForUser(req.user.id),
  ])
  res.json({
    user: req.user,
    stats: {
      posts: posts.length,
      published: posts.filter((p) => p.status === 'published').length,
      scheduled: posts.filter((p) => p.status === 'scheduled').length,
      accounts: accounts.length,
    },
    billing: {
      planId: billing.planId,
      plan: billing.plan,
      status: billing.status,
      admin: billing.admin,
      renewAt: billing.renewAt,
      usage: billing.usage,
      limits: billing.limits,
      withinQuota: billing.withinQuota,
    },
    platforms: Array.from(new Set(accounts.map((a) => a.platform))),
  })
})

api.get('/accounts', requireUser, async (req, res) => {
  const accounts = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
    sort: 'created',
  })
  res.json({ items: accounts.map(sanitizeAccount) })
})

api.get('/platform-credentials', requireUser, async (req, res) => {
  try {
    const creds = await listPlatformCreds(req.user.id)
    res.json({ items: creds })
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Could not load platform credentials' })
  }
})

api.put('/platform-credentials/:platform', requireUser, async (req, res) => {
  const { platform } = req.params
  if (!PLATFORMS_WITH_CREDS.includes(platform)) {
    return res.status(400).json({ error: 'Unsupported platform' })
  }
  try {
    await upsertPlatformCreds(req.user.id, platform, req.body || {})
    const creds = await listPlatformCreds(req.user.id)
    res.json({ ok: true, item: creds[platform] })
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Could not save credentials' })
  }
})

api.delete('/platform-credentials/:platform', requireUser, async (req, res) => {
  const { platform } = req.params
  if (!PLATFORMS_WITH_CREDS.includes(platform)) {
    return res.status(400).json({ error: 'Unsupported platform' })
  }
  try {
    await deletePlatformCreds(req.user.id, platform)
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Could not delete credentials' })
  }
})

api.post('/accounts/demo', requireUser, async (req, res) => {
  if (!demoMode()) {
    return res.status(403).json({ error: 'Demo mode is off. Connect a real channel instead.' })
  }
  const existing = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user} && demo = true', { user: req.user.id }),
  })
  const have = new Set(existing.map((a) => a.platform))
  const created = []
  for (const platform of ['youtube', 'instagram']) {
    if (have.has(platform)) continue
    const account = await pb.collection('social_accounts').create({
      user: req.user.id,
      platform,
      external_id: `demo-${platform}-${req.user.id}`,
      account_name:
        platform === 'youtube'
          ? `${req.user.name || req.user.email.split('@')[0]} · YouTube`
          : `@${(req.user.name || req.user.email.split('@')[0]).toLowerCase().replace(/[^a-z0-9._]/g, '')}`,
      avatar_url: '',
      access_token: 'demo',
      refresh_token: '',
      expires_at: '',
      scopes: '',
      status: 'connected',
      demo: true,
      meta: { demo: true },
    })
    created.push(sanitizeAccount(account))
  }
  if (created.length) {
    await logActivity(req.user.id, 'account', 'Demo accounts connected', { platforms: created.map((c) => c.platform) })
  }
  res.json({ items: created })
})

api.post('/accounts/telegram', requireUser, async (req, res) => {
  const botToken = String(req.body?.botToken || '').trim()
  const chatId = String(req.body?.chatId || '').trim()
  if (!botToken) return res.status(400).json({ error: 'Paste the bot token from @BotFather.' })
  if (!chatId) return res.status(400).json({ error: 'Paste the chat id or @channelname.' })

  try {
    const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`)
    const me = await meRes.json().catch(() => ({}))
    if (!meRes.ok || !me.ok) {
      throw new Error(me?.description || 'That bot token was not accepted by Telegram.')
    }

    let chatTitle = chatId
    let username = ''
    try {
      const chatRes = await fetch(
        `https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(chatId)}`,
      )
      const chat = await chatRes.json().catch(() => ({}))
      if (chatRes.ok && chat.ok) {
        chatTitle = chat.result?.title || chat.result?.username || chatId
        username = chat.result?.username || ''
      }
    } catch {
      // keep the raw chat id as the title
    }

    const data = {
      user: req.user.id,
      platform: 'telegram',
      external_id: chatId,
      account_name: username ? `@${username}` : chatTitle,
      avatar_url: '',
      access_token: botToken,
      refresh_token: '',
      expires_at: '',
      scopes: 'bot',
      status: 'connected',
      demo: false,
      meta: { bot: me.result?.username || '', botName: me.result?.first_name || '', chatTitle },
    }
    const existing = await pb.collection('social_accounts').getFullList({
      filter: pb.filter('user = {:user} && platform = "telegram"', { user: req.user.id }),
    })
    if (existing.length) {
      await pb.collection('social_accounts').update(existing[0].id, data)
    } else {
      await pb.collection('social_accounts').create(data)
    }
    await logActivity(req.user.id, 'account', `Connected telegram: ${data.account_name}`, {
      platform: 'telegram',
    })
    res.json({ ok: true, account: sanitizeAccount(data) })
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not connect that Telegram bot.' })
  }
})

api.delete('/accounts/:id', requireUser, async (req, res) => {
  const account = await pb.collection('social_accounts').getOne(req.params.id).catch(() => null)
  if (!account || account.user !== req.user.id) return res.status(404).json({ error: 'Account not found' })
  await pb.collection('social_accounts').delete(account.id)
  await logActivity(req.user.id, 'account', `Disconnected ${account.platform}`, { platform: account.platform })
  res.json({ ok: true })
})

api.get('/posts', requireUser, async (req, res) => {
  const filter = req.query.status
    ? pb.filter('user = {:user} && status = {:status}', { user: req.user.id, status: req.query.status })
    : pb.filter('user = {:user}', { user: req.user.id })
  const posts = await pb.collection('posts').getFullList({ filter, sort: '-created' })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  const byPost = new Map()
  for (const target of targets) {
    if (!byPost.has(target.post)) byPost.set(target.post, [])
    byPost.get(target.post).push(target)
  }
  res.json({
    items: posts.map((post) => ({ ...post, targets: byPost.get(post.id) || [] })),
  })
})

api.get('/posts/:id', requireUser, async (req, res) => {
  const post = await pb.collection('posts').getOne(req.params.id).catch(() => null)
  if (!post || post.user !== req.user.id) return res.status(404).json({ error: 'Post not found' })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post}', { post: post.id }),
  })
  res.json({ ...post, targets })
})

api.post('/posts/:id/submit', requireUser, async (req, res) => {
  try {
    const post = await pb.collection('posts').getOne(req.params.id).catch(() => null)
    if (!post || post.user !== req.user.id) return res.status(404).json({ error: 'Post not found' })

    const platforms = Array.isArray(req.body?.platforms)
      ? req.body.platforms.filter((p) => PLATFORMS.includes(p))
      : []
    if (!platforms.length) return res.status(400).json({ error: 'Choose at least one platform.' })

    const content = (req.body?.content ?? post.content ?? '').trim()
    if (!content && !(post.media || []).length) {
      return res.status(400).json({ error: 'Write something or add media first.' })
    }

    const files = post.media || []
    for (const platform of platforms) {
      if (platform === 'youtube' && !files.some((f) => VIDEO_EXT.test(f))) {
        return res.status(400).json({ error: 'YouTube needs a video file.' })
      }
      if (platform === 'instagram' && !files.some((f) => IMAGE_EXT.test(f) || VIDEO_EXT.test(f))) {
        return res.status(400).json({ error: 'Instagram needs an image or video file.' })
      }
    }

    const scheduledAt = req.body?.scheduledAt ? new Date(req.body.scheduledAt) : null
    const isFuture = scheduledAt && !Number.isNaN(scheduledAt.getTime()) && scheduledAt.getTime() > Date.now() + 5000
    const shareToken = post.share_token || mediaToken()
    const visibility = ['public', 'private', 'unlisted'].includes(req.body?.visibility)
      ? req.body.visibility
      : post.visibility || process.env.YOUTUBE_PRIVACY || 'public'

    await prepareTargets(post, platforms)

    const updated = await pb.collection('posts').update(post.id, {
      content,
      title: (req.body?.title ?? post.title ?? '').slice(0, 200),
      share_token: shareToken,
      timezone: req.body?.timezone || post.timezone || '',
      visibility,
      status: isFuture ? 'scheduled' : 'publishing',
      scheduled_at: isFuture ? scheduledAt.toISOString() : '',
      last_error: '',
      published_at: '',
    })

    if (!isFuture) {
      setTimeout(() => {
        processPost(post.id).catch((err) => console.error('[publish]', err))
      }, 50)
    } else {
      await logActivity(req.user.id, 'post', `Scheduled for ${scheduledAt.toLocaleString()}`, {
        post: post.id,
        platforms,
      })
    }

    res.json({ ok: true, post: updated })
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not submit post' })
  }
})

api.post('/posts/:id/retry', requireUser, async (req, res) => {
  const post = await pb.collection('posts').getOne(req.params.id).catch(() => null)
  if (!post || post.user !== req.user.id) return res.status(404).json({ error: 'Post not found' })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post} && status != "published"', { post: post.id }),
  })
  for (const target of targets) {
    await pb.collection('post_targets').update(target.id, { status: 'pending', error: '' })
  }
  await pb.collection('posts').update(post.id, { status: 'publishing', last_error: '' })
  setTimeout(() => processPost(post.id).catch((err) => console.error('[publish]', err)), 50)
  res.json({ ok: true })
})

api.delete('/posts/:id', requireUser, async (req, res) => {
  const post = await pb.collection('posts').getOne(req.params.id).catch(() => null)
  if (!post || post.user !== req.user.id) return res.status(404).json({ error: 'Post not found' })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('post = {:post}', { post: post.id }),
  })
  for (const target of targets) {
    if (target.status === 'published' && target.remote_id && target.account) {
      const account = await pb.collection('social_accounts').getOne(target.account).catch(() => null)
      if (account) {
        try {
          await removeRemote(target.platform, target, account)
        } catch (err) {
          console.error('[remote-delete]', target.platform, err.message)
        }
      }
    }
    await pb.collection('post_targets').delete(target.id).catch(() => {})
  }
  await pb.collection('posts').delete(post.id)
  res.json({ ok: true })
})

api.get('/stats', requireUser, async (req, res) => {
  const posts = await pb.collection('posts').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  const days = []
  for (let i = 6; i >= 0; i--) {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - i)
    const next = new Date(date)
    next.setDate(next.getDate() + 1)
    const count = posts.filter((p) => {
      const created = new Date(p.created)
      return created >= date && created < next
    }).length
    days.push({ date: date.toISOString().slice(0, 10), count })
  }
  res.json({
    posts: posts.length,
    published: posts.filter((p) => p.status === 'published' || p.status === 'partial').length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
    failed: posts.filter((p) => p.status === 'failed').length,
    accounts: new Set(targets.map((t) => t.account).filter(Boolean)).size,
    byPlatform: Object.fromEntries(
      PLATFORMS.map((p) => [p, targets.filter((t) => t.platform === p).length]),
    ),
    week: days,
  })
})

api.get('/activity', requireUser, async (req, res) => {
  const items = await pb.collection('activity').getList(1, 12, {
    filter: pb.filter('user = {:user}', { user: req.user.id }),
    sort: '-created',
  })
  res.json({ items: items.items })
})

api.post('/demo/seed', requireUser, async (req, res) => {
  if (!demoMode()) {
    return res.status(403).json({ error: 'Demo mode is off. Connect a real channel instead.' })
  }
  const existing = await pb.collection('social_accounts').getFullList({
    filter: pb.filter('user = {:user} && demo = true', { user: req.user.id }),
  })
  const have = new Set(existing.map((a) => a.platform))
  for (const platform of ['youtube', 'instagram']) {
    if (have.has(platform)) continue
    await pb.collection('social_accounts').create({
      user: req.user.id,
      platform,
      external_id: `demo-${platform}-${req.user.id}`,
      account_name:
        platform === 'youtube'
          ? `${req.user.name || req.user.email.split('@')[0]} · YouTube`
          : `@${(req.user.name || req.user.email.split('@')[0]).toLowerCase().replace(/[^a-z0-9._]/g, '')}`,
      status: 'connected',
      demo: true,
      access_token: 'demo',
      meta: { demo: true },
    })
  }

  const existingPosts = await pb.collection('posts').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  if (!existingPosts.length) {
    const now = Date.now()
    const samples = [
      {
        title: 'Behind the scenes',
        content: 'A little look behind the scenes of today’s shoot. Which shot is your favourite? #creator #bts',
        status: 'published',
        published_at: new Date(now - 86400000).toISOString(),
        share_token: mediaToken(),
      },
      {
        title: 'New video this Friday',
        content: 'Something new is coming this Friday. Turn on notifications so you don’t miss it. #newvideo',
        status: 'scheduled',
        scheduled_at: new Date(now + 86400000).toISOString(),
        share_token: mediaToken(),
      },
      {
        title: 'Draft idea',
        content: 'Three tips that changed how I post consistently…',
        status: 'draft',
        share_token: mediaToken(),
      },
    ]
    for (const sample of samples) {
      await pb.collection('posts').create({ user: req.user.id, ...sample })
    }
  }

  await logActivity(req.user.id, 'system', 'Demo workspace loaded')
  res.json({ ok: true })
})

api.delete('/account', requireUser, async (req, res) => {
  try {
    await pb.collection('users').delete(req.user.id)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not delete account' })
  }
})

api.get('/admin/overview', requireUser, async (req, res) => {
  const admin = await isAdmin(req.user.id)
  if (!admin) return res.status(403).json({ error: 'Admin access required.' })

  const [users, runs, posts, accounts] = await Promise.all([
    pb.collection('users').getFullList({ sort: '-created', fields: 'id,email,name,plan,plan_status,plan_renew_at,is_admin,created' }).catch(() => []),
    pb.collection('agent_runs').getFullList({ sort: '-created', fields: 'id,user,status,title,topic,created,updated,published_at,error,video_duration,video_size' }).catch(() => []),
    pb.collection('posts').getFullList({ fields: 'id,user,status,created' }).catch(() => []),
    pb.collection('social_accounts').getFullList({ fields: 'id,user,platform,status,demo,created' }).catch(() => []),
  ])

  const byUser = {}
  for (const u of users) byUser[u.id] = { posts: 0, runs: 0, accounts: 0 }
  for (const p of posts) if (byUser[p.user]) byUser[p.user].posts++
  for (const r of runs) if (byUser[r.user]) byUser[r.user].runs++
  for (const a of accounts) if (byUser[a.user]) byUser[a.user].accounts++

  res.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name || '',
      plan: u.plan || 'free',
      plan_status: u.plan_status || 'active',
      plan_renew_at: u.plan_renew_at || '',
      is_admin: Boolean(u.is_admin),
      created: u.created,
      ...(byUser[u.id] || {}),
    })),
    runs: runs.slice(0, 50).map((r) => ({
      id: r.id,
      user: r.user,
      status: r.status,
      title: r.title || '',
      topic: r.topic || '',
      created: r.created,
      updated: r.updated,
      published_at: r.published_at || '',
      error: r.error || '',
      video_duration: r.video_duration || 0,
      video_size: r.video_size || 0,
    })),
    totals: {
      users: users.length,
      runs: runs.length,
      posts: posts.length,
      accounts: accounts.length,
    },
  })
})

api.get('/media/:token/:filename', async (req, res) => {
  try {
    const { token, filename } = req.params
    if (!token || !filename) return res.status(404).end()
    const posts = await pb.collection('posts').getFullList({
      filter: pb.filter('share_token = {:token}', { token }),
    })
    const post = posts[0]
    if (!post || !(post.media || []).includes(filename)) return res.status(404).end()

    const upstream = await pbAdminFetch(
      `/api/files/${post.collectionId}/${post.id}/${encodeURIComponent(filename)}`,
      { headers: { Range: req.headers.range || '' } },
    )
    if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status).end()
    res.setHeader('Content-Type', mimeFor(filename))
    res.setHeader('Cache-Control', 'public, max-age=3600')
    const length = upstream.headers.get('content-length')
    if (length) res.setHeader('Content-Length', length)
    const range = upstream.headers.get('content-range')
    if (range) res.setHeader('Content-Range', range)
    if (upstream.status === 206) res.status(206)
    const buffer = Buffer.from(await upstream.arrayBuffer())
    res.send(buffer)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Apply the async wrapper to every registered route handler (after all routes
// are declared above). Handlers with 4 arguments are error middleware and keep
// their arity so Express still routes errors to them.
for (const layer of api.stack) {
  if (!layer.route) continue
  for (const entry of layer.route.stack) {
    if (entry.handle.length >= 4) continue
    entry.handle = ah(entry.handle)
  }
}
