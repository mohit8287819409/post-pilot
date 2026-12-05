import { appendFile } from 'node:fs/promises'
import { pb } from './pb.js'

const TRACE = process.env.BILLING_TRACE_FILE

function scrubTrace(value) {
  if (Array.isArray(value)) return value.map(scrubTrace)
  if (!value || typeof value !== 'object') return value
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    if (/email/i.test(k)) out[k] = '[redacted]'
    else out[k] = scrubTrace(v)
  }
  return out
}

async function trace(event) {
  if (!TRACE) return
  const safe = scrubTrace(event || {})
  await appendFile(TRACE, `${JSON.stringify({ t: new Date().toISOString(), ...safe })}\n`).catch(() => {})
}

export { trace }

export const PLAN_ORDER = ['free', 'creator', 'studio']

export const PLANS = {
  free: {
    id: 'free',
    name: 'Starter',
    tagline: 'Try the full studio before you pay.',
    price: 0,
    annual: 0,
    currency: 'INR',
    badge: '',
    limits: {
      videosPerMonth: 5,
      maxPerDay: 1,
      autopilot: false,
      priority: false,
    },
    features: [
      '5 AI videos every month',
      'Manual runs and previews',
      'Real trending visuals',
      'Voice, music and caption controls',
      'Publish to all connected platforms',
    ],
  },
  creator: {
    id: 'creator',
    name: 'Creator',
    tagline: 'For creators posting every week.',
    price: 499,
    annual: 4990,
    currency: 'INR',
    badge: 'Most popular',
    limits: {
      videosPerMonth: 30,
      maxPerDay: 2,
      autopilot: true,
      priority: false,
    },
    features: [
      '30 AI videos every month',
      'Auto Pilot publishing',
      'Up to 2 videos per day',
      'Background music and transitions',
      'Multi-platform auto posting',
      'All voices and languages',
    ],
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    tagline: 'For channels that publish every day.',
    price: 1299,
    annual: 12990,
    currency: 'INR',
    badge: 'Best for channels',
    limits: {
      videosPerMonth: 100,
      maxPerDay: 5,
      autopilot: true,
      priority: true,
    },
    features: [
      '100 AI videos every month',
      'Auto Pilot publishing',
      'Up to 5 videos per day',
      'Every template and voice',
      'Priority rendering',
      'Multi-platform auto posting',
    ],
  },
}

export function normalizePlanId(value) {
  return Object.prototype.hasOwnProperty.call(PLANS, value) ? value : 'free'
}

export function planList() {
  return PLAN_ORDER.map((id) => {
    const plan = PLANS[id]
    return {
      ...plan,
      limits: { ...plan.limits },
      features: [...plan.features],
      monthlyEquivalent: plan.annual ? Math.round(plan.annual / 12) : 0,
    }
  })
}

export function adminEmails() {
  return String(process.env.BILLING_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
}

export function isBillingAdmin(user) {
  if (!user) return false
  if (user.is_admin) return true
  return adminEmails().includes(String(user.email || '').toLowerCase())
}

function monthStart() {
  const start = new Date()
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1, 0, 0, 0, 0))
}

export async function monthlyUsage(userId) {
  const [runs, posts] = await Promise.all([
    pb.collection('agent_runs').getFullList({
      filter: pb.filter('user = {:user} && created >= {:since} && status != "failed"', {
        user: userId,
        since: monthStart().toISOString(),
      }),
      fields: 'id,status,created',
    }),
    pb.collection('posts').getFullList({
      filter: pb.filter('user = {:user} && created >= {:since}', {
        user: userId,
        since: monthStart().toISOString(),
      }),
      fields: 'id,created',
    }),
  ])
  return {
    videos: runs.length,
    posts: posts.length,
    periodStart: monthStart().toISOString(),
  }
}

/**
 * A paid plan stays usable until the paid period ends. Once it expires (or a
 * payment fails) the account falls back to the free limits without losing data.
 */
export async function getBillingState(user) {
  const requestedPlan = normalizePlanId(user?.plan)
  const status = String(user?.plan_status || '').toLowerCase()
  const renewAt = user?.plan_renew_at ? new Date(user.plan_renew_at) : null
  const renewsInFuture = !renewAt || Number.isNaN(renewAt.getTime()) || renewAt.getTime() > Date.now()
  const paidStillActive =
    requestedPlan !== 'free' &&
    ['active', 'trialing', 'canceled', ''].includes(status) &&
    renewsInFuture
  const planId = paidStillActive || requestedPlan === 'free' ? requestedPlan : 'free'
  const plan = PLANS[planId]
  const admin = isBillingAdmin(user)
  const usage = user?.id ? await monthlyUsage(user.id) : { videos: 0, posts: 0 }
  const limit = plan.limits.videosPerMonth
  const used = usage.videos
  const remaining = Math.max(0, limit - used)

  return {
    planId,
    plan,
    plans: planList(),
    status: paidStillActive || planId === 'free' ? status || 'active' : 'expired',
    startedAt: user?.plan_started_at || '',
    renewAt: user?.plan_renew_at || '',
    provider: user?.plan_provider || '',
    reference: user?.plan_ref || '',
    admin,
    usage: {
      videos: used,
      posts: usage.posts,
      limit,
      remaining,
      percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : 0,
      periodStart: usage.periodStart,
    },
    withinQuota: admin || used < limit,
    limits: plan.limits,
  }
}

/**
 * Plan state must never come from a cached auth snapshot: a payment or a
 * manual activation has to apply to the very next request.
 */
export async function billingForUser(userId) {
  try {
    const user = await pb.collection('users').getOne(userId)
    return await getBillingState(user)
  } catch {
    return await getBillingState(null)
  }
}

export async function activateUserPlan({
  userId,
  planId,
  months = 1,
  provider = 'manual',
  reference = '',
  amount = 0,
  currency = 'INR',
  meta = {},
}) {
  const plan = PLANS[normalizePlanId(planId)]
  if (!plan || plan.id === 'free') throw new Error('Choose a paid plan.')

  const user = await pb.collection('users').getOne(userId)
  await trace({ event: 'activate', userId, email: user.email, planId: plan.id, months, provider, reference })
  const now = new Date()
  const currentEnd = user.plan_renew_at ? new Date(user.plan_renew_at) : null
  const base =
    currentEnd && !Number.isNaN(currentEnd.getTime()) && currentEnd.getTime() > now.getTime()
      ? currentEnd
      : now
  const periodEnd = new Date(base)
  periodEnd.setMonth(periodEnd.getMonth() + Math.max(1, Math.min(24, Number(months) || 1)))

  const updated = await pb.collection('users').update(user.id, {
    plan: plan.id,
    plan_status: 'active',
    plan_started_at: user.plan_started_at || now.toISOString(),
    plan_renew_at: periodEnd.toISOString(),
    plan_provider: String(provider || 'manual').slice(0, 40),
    plan_ref: String(reference || '').slice(0, 200),
  })
  await trace({ event: 'activated', userId: user.id, email: user.email, renewAt: periodEnd.toISOString() })

  await pb.collection('subscriptions').create({
    user: user.id,
    plan: plan.id,
    status: 'active',
    provider: String(provider || 'manual').slice(0, 40),
    provider_ref: String(reference || '').slice(0, 200),
    amount: Math.max(0, Number(amount) || 0),
    currency: String(currency || 'INR').slice(0, 8),
    started_at: now.toISOString(),
    current_period_end: periodEnd.toISOString(),
    meta,
  })

  return { user: updated, periodEnd }
}

export async function cancelUserPlan(userId) {
  const user = await pb.collection('users').getOne(userId)
  if (normalizePlanId(user.plan) === 'free') throw new Error('You are already on the free plan.')
  const updated = await pb.collection('users').update(user.id, {
    plan_status: 'canceled',
  })
  return updated
}

export function planOptions() {
  return planList().map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: plan.price,
    annual: plan.annual,
    currency: plan.currency,
  }))
}
