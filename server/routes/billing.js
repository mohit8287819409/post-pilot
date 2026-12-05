import express from 'express'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { pb } from '../pb.js'
import { requireUser, clearAuthCache } from '../auth.js'
import {
  PLANS,
  activateUserPlan,
  adminEmails,
  cancelUserPlan,
  getBillingState,
  isBillingAdmin,
  normalizePlanId,
  planList,
  trace,
} from '../plans.js'

export const billingRouter = express.Router()

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// Temporary audit hook: every billing write is logged with its body so plan
// changes can always be explained.
billingRouter.use((req, _res, next) => {
  if (req.method === 'POST') {
    trace({ event: 'billing-post', path: req.path, body: req.body }).catch(() => {})
  }
  next()
})

function razorpayReady() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
}

async function razorpayRequest(path, { method = 'GET', body } = {}) {
  if (!razorpayReady()) {
    const error = new Error('Razorpay keys are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.')
    error.status = 503
    throw error
  }
  const authorization = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
  ).toString('base64')
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${authorization}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = new Error(data?.error?.description || data?.error?.message || `Razorpay error (${res.status})`)
    error.status = res.status >= 400 && res.status < 500 ? 400 : 502
    error.data = data
    throw error
  }
  return data
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''))
  const b = Buffer.from(String(right || ''))
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

async function freshUser(userId, fallback) {
  try {
    return await pb.collection('users').getOne(userId)
  } catch {
    return fallback
  }
}

// The plan lives on the user record, so a cached auth snapshot would keep the
// old plan for up to 30 seconds. Drop it after every plan change.
function dropAuthCache(req) {
  if (req?.pbToken) clearAuthCache(req.pbToken)
  if (req?.headers?.authorization) clearAuthCache(req.headers.authorization.replace(/^Bearer\s+/i, '').trim())
}

async function historyFor(userId) {
  const [subscriptions, orders] = await Promise.all([
    pb.collection('subscriptions').getFullList({
      filter: pb.filter('user = {:user}', { user: userId }),
      sort: '-created',
      fields: 'id,plan,status,provider,amount,currency,started_at,current_period_end,created',
    }),
    pb.collection('billing_orders').getFullList({
      filter: pb.filter('user = {:user}', { user: userId }),
      sort: '-created',
      fields: 'id,plan,months,amount,currency,status,created,paid_at',
    }),
  ])
  return { subscriptions, orders }
}

// Public pricing data. Hiding the key secret, exposing only the checkout key id.
billingRouter.get('/plans', (_req, res) => {
  res.json({
    plans: planList(),
    currency: 'INR',
    provider: {
      razorpay: razorpayReady(),
      keyId: razorpayReady() ? process.env.RAZORPAY_KEY_ID : '',
    },
  })
})

billingRouter.get('/me', requireUser, ah(async (req, res) => {
  const user = await freshUser(req.user.id, req.user)
  const state = await getBillingState(user)
  const history = await historyFor(user.id)
  res.json({
    ...state,
    provider: {
      razorpay: razorpayReady(),
      keyId: razorpayReady() ? process.env.RAZORPAY_KEY_ID : '',
    },
    history,
  })
}))

billingRouter.post('/checkout', requireUser, ah(async (req, res) => {
  if (!razorpayReady()) {
    return res.status(503).json({
      error: 'Razorpay keys are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.',
      code: 'PAYMENT_NOT_CONFIGURED',
    })
  }

  const planId = normalizePlanId(req.body?.plan)
  const plan = PLANS[planId]
  if (!plan || plan.id === 'free') return res.status(400).json({ error: 'Choose Creator or Studio.' })

  const months = Number(req.body?.months) === 12 ? 12 : 1
  const amountRupees = months === 12 ? plan.annual : plan.price
  if (!amountRupees) return res.status(400).json({ error: 'This plan is free.' })

  const user = await freshUser(req.user.id, req.user)
  const receipt = `pp_${Date.now().toString(36)}_${String(user.id).slice(-6)}`
  const order = await razorpayRequest('/orders', {
    method: 'POST',
    body: {
      amount: Math.round(amountRupees * 100),
      currency: plan.currency,
      receipt,
      notes: {
        user_id: user.id,
        email: user.email || '',
        plan: plan.id,
        months: String(months),
      },
    },
  })

  await pb.collection('billing_orders').create({
    user: user.id,
    plan: plan.id,
    months,
    amount: amountRupees,
    currency: plan.currency,
    order_id: order.id,
    status: 'pending',
    meta: { receipt },
  })

  res.json({
    order: {
      id: order.id,
      amount: order.amount,
      currency: order.currency,
    },
    plan: { id: plan.id, name: plan.name },
    months,
    keyId: process.env.RAZORPAY_KEY_ID,
    prefill: { name: user.name || '', email: user.email || '' },
  })
}))

billingRouter.post('/verify', requireUser, ah(async (req, res) => {
  const orderId = String(req.body?.razorpay_order_id || '')
  const paymentId = String(req.body?.razorpay_payment_id || '')
  const signature = String(req.body?.razorpay_signature || '')
  if (!orderId || !paymentId || !signature) {
    return res.status(400).json({ error: 'Payment details are incomplete.' })
  }

  const orders = await pb.collection('billing_orders').getFullList({
    filter: pb.filter('order_id = {:order} && user = {:user}', {
      order: orderId,
      user: req.user.id,
    }),
  })
  const record = orders[0]
  if (!record) return res.status(404).json({ error: 'Payment order not found.' })
  if (record.status === 'paid') {
    const user = await freshUser(req.user.id, req.user)
    return res.json({ ok: true, alreadyPaid: true, billing: await getBillingState(user) })
  }

  const expected = createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
  if (!safeEqual(expected, signature)) {
    return res.status(400).json({ error: 'Payment signature verification failed.' })
  }

  const payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`)
  const paidAmount = Math.round((Number(payment.amount) || 0) / 100)
  const okStatus = ['captured', 'authorized'].includes(String(payment.status))
  if (payment.order_id !== orderId || !okStatus || paidAmount < Number(record.amount)) {
    return res.status(400).json({ error: 'The payment could not be verified. Contact support with your payment id.' })
  }

  await pb.collection('billing_orders').update(record.id, {
    status: 'processing',
    payment_id: paymentId,
  })

  try {
    await activateUserPlan({
      userId: req.user.id,
      planId: record.plan,
      months: record.months || 1,
      provider: 'razorpay',
      reference: paymentId,
      amount: paidAmount,
      currency: payment.currency || record.currency || 'INR',
      meta: { orderId, paymentStatus: payment.status },
    })
    await pb.collection('billing_orders').update(record.id, {
      status: 'paid',
      payment_id: paymentId,
      paid_at: new Date().toISOString(),
    })
  } catch (err) {
    await pb.collection('billing_orders').update(record.id, {
      status: 'paid_activation_failed',
      payment_id: paymentId,
      error: String(err.message || err).slice(0, 1000),
    })
    throw err
  }

  const user = await freshUser(req.user.id, req.user)
  dropAuthCache(req)
  res.json({
    ok: true,
    billing: await getBillingState(user),
    activation: {
      plan: record.plan,
      months: record.months || 1,
      paymentId,
    },
  })
}))

billingRouter.post('/cancel', requireUser, ah(async (req, res) => {
  const user = await cancelUserPlan(req.user.id)
  dropAuthCache(req)
  res.json({ ok: true, billing: await getBillingState(user) })
}))

billingRouter.get('/history', requireUser, ah(async (req, res) => {
  res.json(await historyFor(req.user.id))
}))

// The owner can activate a plan without Razorpay (comp accounts, manual UPI
// payments, support cases). Only emails in BILLING_ADMIN_EMAILS can do this.
billingRouter.post('/admin/activate', requireUser, ah(async (req, res) => {
  const actor = await freshUser(req.user.id, req.user)
  if (!isBillingAdmin(actor)) return res.status(403).json({ error: 'Admin access required.' })

  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ error: 'Enter the account email.' })
  const users = await pb.collection('users').getFullList({
    filter: pb.filter('email = {:email}', { email }),
    fields: 'id,email,name,plan',
  })
  const target = users[0]
  if (!target) return res.status(404).json({ error: 'No account found with that email.' })

  const planId = normalizePlanId(req.body?.plan)
  if (planId === 'free') return res.status(400).json({ error: 'Choose Creator or Studio.' })
  const months = Math.max(1, Math.min(24, Number(req.body?.months) || 1))

  // The owner account is the workspace owner. Changing it needs an explicit
  // confirmation so a stray click can never downgrade the owner silently.
  const isOwnerTarget = adminEmails().includes(email)
  if (isOwnerTarget && planId !== 'studio' && req.body?.confirmOwner !== true) {
    return res.status(400).json({
      error: 'This is the owner account. Confirm the change to continue.',
      code: 'CONFIRM_OWNER_CHANGE',
    })
  }

  const result = await activateUserPlan({
    userId: target.id,
    planId,
    months,
    provider: 'manual',
    reference: `admin:${actor.email}`,
    amount: 0,
    meta: { activatedBy: actor.email },
  })
  dropAuthCache(req)
  res.json({
    ok: true,
    user: {
      id: target.id,
      email: target.email,
      name: target.name,
      plan: result.user.plan,
      plan_renew_at: result.user.plan_renew_at,
    },
  })
}))
