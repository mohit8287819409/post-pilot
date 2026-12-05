import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  CreditCard,
  Crown,
  Loader2,
  Rocket,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { Badge, Field, PageLoader, Spinner } from '../components/UI'
import { inr } from '../lib/plans'

let razorpayPromise = null

function loadRazorpay() {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(window.Razorpay)
  if (!razorpayPromise) {
    razorpayPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.async = true
      script.onload = () => resolve(window.Razorpay)
      script.onerror = () => reject(new Error('Could not load Razorpay Checkout. Check your internet connection.'))
      document.body.appendChild(script)
    })
  }
  return razorpayPromise
}

function PlanIcon({ id }) {
  if (id === 'studio') return <Crown size={22} />
  if (id === 'creator') return <Rocket size={22} />
  return <Sparkles size={22} />
}

function dateLabel(value) {
  if (!value) return ''
  try {
    return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return ''
  }
}

export default function Pricing() {
  const [billing, setBilling] = useState(null)
  const [loading, setLoading] = useState(true)
  const [annual, setAnnual] = useState(false)
  const [paying, setPaying] = useState('')
  const [adminForm, setAdminForm] = useState({ email: '', plan: 'creator', months: 1 })
  const [activating, setActivating] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api('/billing/me')
      setBilling(data)
      window.dispatchEvent(new Event('postpilot:billing'))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function upgrade(planId) {
    if (!billing) return
    if (planId === 'free') {
      toast.info('You are already on the free Starter plan.')
      return
    }
    if (!billing.provider?.razorpay) {
      toast.error('Razorpay keys are not configured yet. Ask the owner to activate a plan manually.')
      return
    }
    setPaying(planId)
    try {
      const checkout = await api('/billing/checkout', {
        method: 'POST',
        body: { plan: planId, months: annual ? 12 : 1 },
      })
      const Razorpay = await loadRazorpay()
      const rzp = new Razorpay({
        key: checkout.keyId,
        amount: checkout.order.amount,
        currency: checkout.order.currency,
        name: 'PostPilot',
        description: `${checkout.plan.name} plan · ${checkout.months === 12 ? '12 months' : '1 month'}`,
        order_id: checkout.order.id,
        prefill: checkout.prefill,
        theme: { color: '#ffd21f' },
        handler: async (response) => {
          try {
            const result = await api('/billing/verify', {
              method: 'POST',
              body: {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
            })
            toast.success(`Payment successful — ${result.billing.plan.name} plan is active.`)
            await load()
          } catch (err) {
            toast.error(err.message)
          } finally {
            setPaying('')
          }
        },
        modal: {
          ondismiss: () => setPaying(''),
        },
      })
      rzp.on('payment.failed', (response) => {
        toast.error(response?.error?.description || 'Payment failed. You can try again.')
        setPaying('')
      })
      rzp.open()
    } catch (err) {
      toast.error(err.message)
      setPaying('')
    }
  }

  async function cancelRenewal() {
    if (!window.confirm('Cancel renewal? Your plan stays active until the current period ends.')) return
    try {
      await api('/billing/cancel', { method: 'POST' })
      toast.success('Renewal cancelled. Your plan stays active until the period ends.')
      await load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  async function activateManually() {
    const planLabel = adminForm.plan === 'studio' ? 'Studio' : 'Creator'
    const months = Number(adminForm.months) || 1
    const ok = window.confirm(
      `Activate ${planLabel} for ${adminForm.email.trim()} for ${months} month${months === 1 ? '' : 's'}?`,
    )
    if (!ok) return
    setActivating(true)
    try {
      const result = await api('/billing/admin/activate', {
        method: 'POST',
        body: {
          email: adminForm.email,
          plan: adminForm.plan,
          months,
          confirmOwner: true,
        },
      })
      toast.success(`${result.user.email} is now on ${result.user.plan}`)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setActivating(false)
    }
  }

  if (loading) return <PageLoader label="Loading plans…" />

  const currentPlan = billing?.plan
  const usage = billing?.usage
  const plans = billing?.plans || []
  const currentId = billing?.planId || 'free'

  return (
    <div className="pricing-page">
      <div className="page-head">
        <div>
          <span className="eyebrow">
            <CreditCard size={14} /> Plans and billing
          </span>
          <h1>Build more videos. Post every day.</h1>
          <p>Every plan includes the full studio. Upgrade when you need more videos and Auto Pilot.</p>
        </div>
        <Badge tone={currentId === 'free' ? 'muted' : 'good'} dot>
          {currentPlan?.name || 'Starter'} plan
        </Badge>
      </div>

      <section className="billing-current">
        <div className="billing-current-main">
          <span className={`billing-current-icon ${currentId}`}>
            <PlanIcon id={currentId} />
          </span>
          <div>
            <span className="card-kicker">Current plan</span>
            <h2>{currentPlan?.name || 'Starter'} {currentPlan?.price ? <em>{inr(currentPlan.price)}/mo</em> : null}</h2>
            <p>
              {billing?.status === 'canceled'
                ? `Renewal cancelled. Access ends ${dateLabel(billing.renewAt) || 'at the end of this period'}.`
                : billing?.renewAt
                  ? `Renews ${dateLabel(billing.renewAt)}`
                  : 'No renewal date. Manual or free access.'}
            </p>
          </div>
        </div>
        <div className="billing-usage">
          <div className="billing-usage-head">
            <span>AI videos this month</span>
            <b>
              {usage?.videos || 0} / {usage?.limit || 0}
            </b>
          </div>
          <div className="billing-bar">
            <i style={{ width: `${usage?.percent || 0}%` }} />
          </div>
          <span className="muted small">
            {billing?.admin ? 'Admin access — limits are bypassed for testing.' : `${usage?.remaining || 0} videos remaining`}
          </span>
        </div>
        <div className="billing-current-actions">
          {currentId !== 'free' && billing?.status !== 'canceled' && (
            <button className="btn ghost small" onClick={cancelRenewal}>
              Cancel renewal
            </button>
          )}
          <a className="text-link small" href="#plans">
            Compare plans <ArrowRight size={14} />
          </a>
        </div>
      </section>

      <div className="pricing-toggle">
        <button className={!annual ? 'on' : ''} onClick={() => setAnnual(false)}>
          Monthly
        </button>
        <button className={annual ? 'on' : ''} onClick={() => setAnnual(true)}>
          Yearly <span>2 months free</span>
        </button>
      </div>

      {!billing?.provider?.razorpay && (
        <div className="notice y">
          <span className="notice-ico">
            <ShieldCheck size={18} />
          </span>
          <div>
            <b>Payment checkout is not connected yet</b>
            <p>
              Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to <code>.env</code> to
              accept cards and UPI. Until then{currentId === 'studio' ? ' your owner plan is active' : ' the owner can activate a plan manually below'}.
            </p>
          </div>
        </div>
      )}

      <section id="plans" className="pricing-grid">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentId
          const price = annual ? plan.annual : plan.price
          return (
            <article key={plan.id} className={`pricing-card ${plan.id} ${isCurrent ? 'is-current' : ''}`}>
              {plan.badge && <span className="pricing-ribbon">{plan.badge}</span>}
              <div className="pricing-card-head">
                <span className="pricing-icon">
                  <PlanIcon id={plan.id} />
                </span>
                <div>
                  <h2>{plan.name}</h2>
                  <p>{plan.tagline}</p>
                </div>
              </div>
              <div className="pricing-price">
                <b>{price ? inr(price) : 'Free'}</b>
                <span>{price ? (annual ? '/ year' : '/ month') : 'forever'}</span>
              </div>
              {annual && plan.price ? (
                <p className="pricing-monthly">
                  {inr(plan.monthlyEquivalent)}/mo · save {inr(plan.price * 12 - plan.annual)}
                </p>
              ) : (
                <p className="pricing-monthly">{plan.price ? 'Cancel anytime' : 'No card needed'}</p>
              )}
              <ul className="pricing-features">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} /> {feature}
                  </li>
                ))}
              </ul>
              <button
                className={`btn wide ${plan.id === 'creator' ? '' : 'ghost'}`}
                disabled={isCurrent || Boolean(paying) || plan.id === 'free'}
                onClick={() => upgrade(plan.id)}
              >
                {paying === plan.id ? <Spinner /> : isCurrent ? <Check size={17} /> : plan.id === 'free' ? <Sparkles size={17} /> : <Zap size={17} />}
                {isCurrent ? 'Current plan' : plan.id === 'free' ? 'Included' : `Upgrade to ${plan.name}`}
              </button>
            </article>
          )
        })}
      </section>

      {billing?.admin && (
        <section className="card admin-billing">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <ShieldCheck size={13} /> Owner tools
              </span>
              <h2>Activate a plan manually</h2>
            </div>
            <Badge tone="warn">Admin only</Badge>
          </div>
          <p className="muted">
            For UPI payments, support cases or comp accounts. This activates the plan immediately and records it
            in billing history.
          </p>
          <div className="field-row admin-billing-fields">
            <Field label="Account email">
              <input
                type="email"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                placeholder="creator@example.com"
              />
            </Field>
            <Field label="Plan">
              <select
                value={adminForm.plan}
                onChange={(e) => setAdminForm({ ...adminForm, plan: e.target.value })}
              >
                <option value="creator">Creator</option>
                <option value="studio">Studio</option>
              </select>
            </Field>
            <Field label="Months">
              <input
                type="number"
                min="1"
                max="24"
                value={adminForm.months}
                onChange={(e) => setAdminForm({ ...adminForm, months: e.target.value })}
              />
            </Field>
            <button className="btn" onClick={activateManually} disabled={activating}>
              {activating ? <Loader2 className="spin" size={17} /> : <ShieldCheck size={17} />} Activate
            </button>
          </div>
        </section>
      )}

      <section className="card billing-history">
        <div className="card-head">
          <div>
            <span className="card-kicker">
              <CreditCard size={13} /> Billing history
            </span>
            <h2>Payments and activations</h2>
          </div>
        </div>
        {!billing?.history?.subscriptions?.length ? (
          <p className="muted">No payments or manual activations yet.</p>
        ) : (
          <div className="billing-table">
            <div className="billing-table-head">
              <span>Plan</span>
              <span>Status</span>
              <span>Amount</span>
              <span>Period</span>
            </div>
            {billing.history.subscriptions.map((item) => (
              <div className="billing-table-row" key={item.id}>
                <b>{item.plan}</b>
                <Badge tone={item.status === 'active' ? 'good' : 'muted'}>{item.status}</Badge>
                <span>{item.amount ? inr(item.amount) : 'Manual'}</span>
                <span>{dateLabel(item.started_at)} → {dateLabel(item.current_period_end)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="pricing-footnote">
        <ShieldCheck size={14} /> Payments are processed by Razorpay. PostPilot never stores your card details.
      </p>
    </div>
  )
}
