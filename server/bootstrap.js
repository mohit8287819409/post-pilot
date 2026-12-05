import { asAdmin, waitForPocketBase, pb } from './pb.js'

const OWNER = 'user = @request.auth.id'

const timestampFields = [
  { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
  { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
]

const usersExtraFields = [
  { name: 'name', type: 'text', max: 120 },
  { name: 'avatar', type: 'file', maxSelect: 1, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
  { name: 'google_id', type: 'text', max: 120 },
  { name: 'timezone', type: 'text', max: 80 },
  { name: 'bio', type: 'text', max: 500 },
  { name: 'plan', type: 'select', maxSelect: 1, values: ['free', 'creator', 'studio'] },
  {
    name: 'plan_status',
    type: 'select',
    maxSelect: 1,
    values: ['active', 'trialing', 'past_due', 'canceled', 'expired'],
  },
  { name: 'plan_started_at', type: 'date' },
  { name: 'plan_renew_at', type: 'date' },
  { name: 'plan_provider', type: 'text', max: 40 },
  { name: 'plan_ref', type: 'text', max: 200 },
  { name: 'is_admin', type: 'bool' },
  { name: 'google_id', type: 'text', max: 120 },
]

const collections = [
  {
    name: 'social_accounts',
    type: 'base',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'platform',
        type: 'select',
        required: true,
        maxSelect: 1,
        values: ['youtube', 'instagram', 'facebook', 'x', 'telegram'],
      },
      { name: 'account_name', type: 'text', max: 200 },
      { name: 'external_id', type: 'text', max: 200 },
      { name: 'avatar_url', type: 'url' },
      { name: 'access_token', type: 'text', max: 8000 },
      { name: 'refresh_token', type: 'text', max: 8000 },
      { name: 'expires_at', type: 'date' },
      { name: 'scopes', type: 'text', max: 2000 },
      {
        name: 'status',
        type: 'select',
        maxSelect: 1,
        values: ['connected', 'expired', 'error'],
      },
      { name: 'demo', type: 'bool' },
      { name: 'meta', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'platform_credentials',
    type: 'base',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    indexes: ['CREATE UNIQUE INDEX idx_platform_credentials_user_platform ON platform_credentials (user, platform)'],
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'platform',
        type: 'select',
        required: true,
        maxSelect: 1,
        values: ['youtube', 'instagram', 'facebook', 'x', 'telegram'],
      },
      { name: 'client_id', type: 'text', max: 500 },
      { name: 'client_secret', type: 'text', max: 500 },
      { name: 'bot_token', type: 'text', max: 500 },
      { name: 'meta', type: 'json', maxSize: 20000 },
    ],
  },
  {
    name: 'posts',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: OWNER,
    updateRule: OWNER,
    deleteRule: OWNER,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'title', type: 'text', max: 200 },
      { name: 'content', type: 'text', max: 20000 },
      {
        name: 'status',
        type: 'select',
        maxSelect: 1,
        values: ['draft', 'scheduled', 'publishing', 'published', 'partial', 'failed'],
      },
      { name: 'scheduled_at', type: 'date' },
      { name: 'timezone', type: 'text', max: 80 },
      { name: 'visibility', type: 'select', maxSelect: 1, values: ['public', 'private', 'unlisted'] },
      { name: 'media', type: 'file', maxSelect: 10, maxSize: 262144000 },
      { name: 'share_token', type: 'text', max: 100 },
      { name: 'published_at', type: 'date' },
      { name: 'last_error', type: 'text', max: 4000 },
    ],
  },
  {
    name: 'post_targets',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'post', type: 'relation', required: true, collectionId: 'posts', maxSelect: 1, cascadeDelete: true },
      {
        name: 'platform',
        type: 'select',
        maxSelect: 1,
        values: ['youtube', 'instagram', 'facebook', 'x', 'telegram'],
      },
      { name: 'account', type: 'relation', collectionId: 'social_accounts', maxSelect: 1, cascadeDelete: false },
      {
        name: 'status',
        type: 'select',
        maxSelect: 1,
        values: ['pending', 'publishing', 'published', 'failed'],
      },
      { name: 'remote_id', type: 'text', max: 300 },
      { name: 'remote_url', type: 'url' },
      { name: 'error', type: 'text', max: 4000 },
      { name: 'published_at', type: 'date' },
      { name: 'attempts', type: 'number', min: 0 },
      { name: 'payload', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'activity',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'kind',
        type: 'select',
        maxSelect: 1,
        values: ['post', 'account', 'error', 'system'],
      },
      { name: 'message', type: 'text', max: 1000 },
      { name: 'meta', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'tool_jobs',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'kind',
        type: 'select',
        required: true,
        maxSelect: 1,
        values: ['shorts', 'carousel'],
      },
      { name: 'source', type: 'file', maxSelect: 10, maxSize: 262144000 },
      { name: 'outputs', type: 'file', maxSelect: 20, maxSize: 262144000 },
      { name: 'status', type: 'select', maxSelect: 1, values: ['ready', 'rendering', 'failed'] },
      { name: 'duration', type: 'number' },
      { name: 'aspect', type: 'select', maxSelect: 1, values: ['9:16', '1:1', '16:9'] },
      { name: 'clips', type: 'json', maxSize: 200000 },
      { name: 'error', type: 'text', max: 4000 },
    ],
  },
  {
    name: 'agent_settings',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    indexes: ['CREATE UNIQUE INDEX idx_agent_settings_user ON agent_settings (user)'],
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'enabled', type: 'bool' },
      { name: 'niche', type: 'text', max: 200 },
      { name: 'region', type: 'text', max: 5 },
      { name: 'visibility', type: 'select', maxSelect: 1, values: ['public', 'private', 'unlisted'] },
      { name: 'max_per_day', type: 'number', min: 1, max: 10 },
      {
        name: 'language',
        type: 'select',
        maxSelect: 1,
        values: ['hinglish', 'english', 'hindi', 'spanish', 'portuguese', 'indonesian', 'arabic', 'french', 'german', 'japanese'],
      },
      {
        name: 'voice',
        type: 'select',
        maxSelect: 1,
        values: ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr'],
      },
      {
        name: 'style',
        type: 'select',
        maxSelect: 1,
        values: ['bold', 'clean', 'cinema', 'neon', 'paper'],
      },
      {
        name: 'music',
        type: 'select',
        maxSelect: 1,
        values: ['auto', 'none', 'chill', 'cinematic', 'upbeat', 'dramatic'],
      },
      {
        name: 'transition',
        type: 'select',
        maxSelect: 1,
        values: ['auto', 'fade', 'cut'],
      },
      {
        name: 'caption_style',
        type: 'select',
        maxSelect: 1,
        values: ['auto', 'bold', 'minimal', 'boxed', 'none'],
      },
      {
        name: 'aspect',
        type: 'select',
        maxSelect: 1,
        values: ['9:16', '1:1', '16:9'],
      },
      { name: 'duration', type: 'number', min: 20, max: 60 },
      {
        name: 'visual_mode',
        type: 'select',
        maxSelect: 1,
        values: ['trending', 'cartoon'],
      },
      {
        name: 'character_preset',
        type: 'select',
        maxSelect: 1,
        values: ['cute-baby', 'funny-animal', 'cartoon-kid', 'sheru-bhai', 'billa', 'sheru-billa', 'mascot', 'anime'],
      },
      { name: 'character_prompt', type: 'text', max: 600 },
      {
        name: 'motion',
        type: 'select',
        maxSelect: 1,
        values: ['auto', 'zoom', 'pan', 'none'],
      },
      { name: 'target_platforms', type: 'json', maxSize: 20000 },
      { name: 'topic_category', type: 'text', max: 60 },
      { name: 'watermark', type: 'text', max: 80 },
      { name: 'last_run_at', type: 'date' },
      { name: 'next_run_at', type: 'date' },
    ],
  },
  {
    name: 'agent_runs',
    type: 'base',
    listRule: OWNER,
    viewRule: OWNER,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'status',
        type: 'select',
        required: true,
        maxSelect: 1,
        values: ['queued', 'running', 'published', 'preview', 'failed'],
      },
      { name: 'instruction', type: 'text', max: 500 },
      { name: 'topic', type: 'text', max: 300 },
      { name: 'title', type: 'text', max: 200 },
      { name: 'creative', type: 'json', maxSize: 20000 },
      { name: 'platforms', type: 'json', maxSize: 20000 },
      { name: 'script', type: 'json', maxSize: 200000 },
      { name: 'video', type: 'file', maxSelect: 5, maxSize: 262144000 },
      { name: 'post', type: 'relation', collectionId: 'posts', maxSelect: 1, cascadeDelete: false },
      { name: 'remote_id', type: 'text', max: 300 },
      { name: 'remote_url', type: 'url' },
      { name: 'publish_results', type: 'json', maxSize: 200000 },
      { name: 'published_at', type: 'date' },
      { name: 'error', type: 'text', max: 2000 },
      { name: 'log', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'subscriptions',
    type: 'base',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'plan', type: 'select', required: true, maxSelect: 1, values: ['free', 'creator', 'studio'] },
      { name: 'status', type: 'select', maxSelect: 1, values: ['active', 'trialing', 'past_due', 'canceled', 'expired'] },
      { name: 'provider', type: 'text', max: 40 },
      { name: 'provider_ref', type: 'text', max: 200 },
      { name: 'amount', type: 'number', min: 0 },
      { name: 'currency', type: 'text', max: 8 },
      { name: 'started_at', type: 'date' },
      { name: 'current_period_end', type: 'date' },
      { name: 'canceled_at', type: 'date' },
      { name: 'meta', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'billing_orders',
    type: 'base',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    indexes: ['CREATE UNIQUE INDEX idx_billing_orders_order ON billing_orders (order_id)'],
    fields: [
      { name: 'user', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'plan', type: 'select', required: true, maxSelect: 1, values: ['free', 'creator', 'studio'] },
      { name: 'months', type: 'number', min: 1, max: 24 },
      { name: 'amount', type: 'number', min: 0 },
      { name: 'currency', type: 'text', max: 8 },
      { name: 'order_id', type: 'text', required: true, max: 100 },
      { name: 'payment_id', type: 'text', max: 100 },
      {
        name: 'status',
        type: 'select',
        maxSelect: 1,
        values: ['pending', 'processing', 'paid', 'paid_activation_failed', 'failed', 'refunded'],
      },
      { name: 'paid_at', type: 'date' },
      { name: 'error', type: 'text', max: 1000 },
      { name: 'meta', type: 'json', maxSize: 100000 },
    ],
  },
  {
    name: 'community_posts',
    type: 'base',
    listRule: '@request.auth.id != ""',
    viewRule: '@request.auth.id != ""',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'author', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      { name: 'title', type: 'text', required: true, max: 200 },
      { name: 'body', type: 'text', max: 4000 },
      { name: 'tags', type: 'json', maxSize: 20000 },
      { name: 'likes', type: 'relation', collectionId: 'users', maxSelect: 200, cascadeDelete: false },
      { name: 'likes_count', type: 'number', min: 0 },
      { name: 'replies_count', type: 'number', min: 0 },
    ],
  },
  {
    name: 'community_replies',
    type: 'base',
    listRule: '@request.auth.id != ""',
    viewRule: '@request.auth.id != ""',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'author', type: 'relation', required: true, collectionId: 'users', maxSelect: 1, cascadeDelete: true },
      {
        name: 'post',
        type: 'relation',
        required: true,
        collectionId: 'community_posts',
        maxSelect: 1,
        cascadeDelete: true,
      },
      { name: 'body', type: 'text', required: true, max: 2000 },
    ],
  },
]

async function ensureUsersFields(admin) {
  const users = await admin.collections.getOne('users')
  const existing = new Set((users.fields || []).map((f) => f.name))
  const missing = usersExtraFields.filter((f) => !existing.has(f.name))
  if (!missing.length) return
  await admin.collections.update('users', { fields: [...users.fields, ...missing] })
  console.log(`[pb] added user fields: ${missing.map((f) => f.name).join(', ')}`)
}

async function ensureSelectValues(admin, collectionName, fieldName, values) {
  let collection
  try {
    collection = await admin.collections.getOne(collectionName)
  } catch {
    return
  }
  const field = (collection.fields || []).find((f) => f.name === fieldName)
  if (!field || field.type !== 'select') return
  const current = field.values || []
  const missing = values.filter((value) => !current.includes(value))
  if (!missing.length) return
  const fields = collection.fields.map((f) => (f.name === fieldName ? { ...f, values } : f))
  await admin.collections.update(collection.id, { fields })
  console.log(`[pb] updated ${collectionName}.${fieldName}: +${missing.join(', ')}`)
}

async function ensureIndexes(admin, collectionName, indexes) {
  const collection = await admin.collections.getOne(collectionName)
  const current = collection.indexes || []
  const missing = indexes.filter((index) => !current.includes(index))
  if (!missing.length) return
  await admin.collections.update(collection.id, { indexes: [...current, ...missing] })
  console.log(`[pb] added index on ${collectionName}`)
}

/**
 * Older builds could create more than one settings row per user (two quick
 * requests both saw "no row yet"). Keep one row and merge the useful values.
 */
async function dedupeAgentSettings() {
  const rows = await pb.collection('agent_settings').getFullList({ sort: '-updated' })
  const byUser = new Map()
  for (const row of rows) {
    const list = byUser.get(row.user) || []
    list.push(row)
    byUser.set(row.user, list)
  }
  for (const [userId, list] of byUser) {
    if (list.length < 2) continue
    const keep = list.find((row) => row.enabled) || list[0]
    const merged = {
      enabled: list.some((row) => row.enabled),
      niche: keep.niche || list.find((row) => row.niche)?.niche || '',
      region: keep.region || list.find((row) => row.region)?.region || 'IN',
      visibility: keep.visibility || list.find((row) => row.visibility)?.visibility || 'public',
      max_per_day: keep.max_per_day || list.find((row) => row.max_per_day)?.max_per_day || 1,
    }
    const lastRun = list.map((row) => row.last_run_at).filter(Boolean).sort().pop()
    const nextRun = list.map((row) => row.next_run_at).filter(Boolean).sort().pop()
    if (lastRun) merged.last_run_at = lastRun
    if (nextRun) merged.next_run_at = nextRun
    await pb.collection('agent_settings').update(keep.id, merged)
    for (const row of list) {
      if (row.id !== keep.id) await pb.collection('agent_settings').delete(row.id)
    }
    console.log(`[pb] merged ${list.length} agent_settings rows for ${userId}`)
  }
}

/**
 * A server restart kills whatever the agent was doing, but the run row would
 * stay "running" forever and burn the monthly quota. Mark those as failed.
 */
async function failOrphanedRuns() {
  const stale = await pb.collection('agent_runs').getFullList({
    filter: 'status = "running" || status = "queued"',
  })
  for (const run of stale) {
    await pb.collection('agent_runs')
      .update(run.id, {
        status: 'failed',
        error: 'The server restarted while this run was in progress. Start it again.',
      })
      .catch(() => {})
  }
  if (stale.length) console.log(`[pb] closed ${stale.length} interrupted agent run(s)`)
}

async function ensureBillingAdmins() {
  const emails = String(process.env.BILLING_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
  for (const email of emails) {
    const rows = await pb.collection('users').getFullList({
      filter: pb.filter('email = {:email}', { email }),
    })
    for (const user of rows) {
      const patch = { is_admin: true }
      const currentPlan = ['creator', 'studio'].includes(user.plan) ? user.plan : ''
      const startedAt = user.plan_started_at || new Date().toISOString()
      const renewAt = user.plan_renew_at || new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000).toISOString()
      if (!currentPlan) {
        patch.plan = 'studio'
        patch.plan_status = 'active'
        patch.plan_started_at = startedAt
        patch.plan_renew_at = renewAt
        patch.plan_provider = 'owner'
        patch.plan_ref = 'owner-access'
      }

      const planForHistory = patch.plan || currentPlan
      if (planForHistory) {
        const existing = await pb.collection('subscriptions').getFullList({
          filter: pb.filter('user = {:user}', { user: user.id }),
          fields: 'id',
        })
        if (!existing.length) {
          await pb.collection('subscriptions')
            .create({
              user: user.id,
              plan: planForHistory,
              status: 'active',
              provider: patch.plan_provider || user.plan_provider || 'owner',
              provider_ref: patch.plan_ref || user.plan_ref || 'owner-access',
              amount: 0,
              currency: 'INR',
              started_at: startedAt,
              current_period_end: renewAt,
              meta: { note: 'Owner workspace access' },
            })
            .catch(() => {})
        }
      }

      await pb.collection('users').update(user.id, patch)
    }
    if (rows.length) console.log(`[pb] billing admin ready: ${email}`)
  }
}

export async function bootstrap() {
  await waitForPocketBase()
  const admin = await asAdmin()
  await ensureUsersFields(admin)
  const users = await admin.collections.getOne('users')
  const ids = { users: users.id }

  for (const definition of collections) {
    await ensureCollectionFields(admin, definition, ids)
  }

  try {
    await dedupeAgentSettings()
    await ensureIndexes(admin, 'agent_settings', [
      'CREATE UNIQUE INDEX idx_agent_settings_user ON agent_settings (user)',
    ])
    await ensureIndexes(admin, 'billing_orders', [
      'CREATE UNIQUE INDEX idx_billing_orders_order ON billing_orders (order_id)',
    ])
  } catch (err) {
    console.warn('[pb] cleanup skipped:', err.message)
  }

  await ensureSelectValues(admin, 'agent_runs', 'status', [
    'queued',
    'running',
    'published',
    'preview',
    'failed',
  ])
  await ensureSelectValues(admin, 'users', 'plan', ['free', 'creator', 'studio'])
  await ensureSelectValues(admin, 'users', 'plan_status', [
    'active',
    'trialing',
    'past_due',
    'canceled',
    'expired',
  ])
  await ensureSelectValues(admin, 'agent_settings', 'language', [
    'hinglish', 'english', 'hindi', 'spanish', 'portuguese', 'indonesian', 'arabic', 'french', 'german', 'japanese',
  ])
  await ensureSelectValues(admin, 'agent_settings', 'voice', [
    'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr',
  ])
  await ensureSelectValues(admin, 'agent_settings', 'visual_mode', ['trending', 'cartoon'])
  await ensureSelectValues(admin, 'agent_settings', 'character_preset', [
    'cute-baby', 'funny-animal', 'cartoon-kid', 'sheru-bhai', 'billa', 'sheru-billa', 'mascot', 'anime',
  ])
  await ensureSelectValues(admin, 'agent_settings', 'motion', ['auto', 'zoom', 'pan', 'none'])

  await ensureBillingAdmins()
  await failOrphanedRuns()

  console.log('[pb] ready')
  return pb
}

async function ensureCollectionFields(admin, definition, ids) {
  let existing = null
  try {
    existing = await admin.collections.getOne(definition.name)
  } catch {
    // create below
  }

  if (!existing) {
    const fields = [...definition.fields, ...timestampFields].map((field) => ({
      ...field,
      ...(field.collectionId && ids[field.collectionId] ? { collectionId: ids[field.collectionId] } : {}),
    }))
    const created = await admin.collections.create({ ...definition, fields })
    ids[definition.name] = created.id
    console.log(`[pb] created collection: ${definition.name}`)
    return created
  }

  ids[definition.name] = existing.id
  const present = new Set((existing.fields || []).map((field) => field.name))
  const additions = [...definition.fields, ...timestampFields]
    .filter((field) => !present.has(field.name))
    .map((field) => ({
      ...field,
      ...(field.collectionId && ids[field.collectionId] ? { collectionId: ids[field.collectionId] } : {}),
    }))

  if (additions.length) {
    await admin.collections.update(existing.id, {
      fields: [...existing.fields, ...additions],
    })
    console.log(
      `[pb] updated ${definition.name}: ${additions.map((field) => field.name).join(', ')}`,
    )
  }

  return existing
}
