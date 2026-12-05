import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Sparkles, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { AuthLayout } from '../components/AuthLayout'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/UI'
import { api } from '../lib/api'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [show, setShow] = useState(false)
  const [demo, setDemo] = useState(true)
  const [busy, setBusy] = useState(false)
  const [demoMode, setDemoMode] = useState(true)

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

  useEffect(() => {
    api('/config')
      .then((cfg) => {
        setDemoMode(Boolean(cfg.demoMode))
        setDemo(Boolean(cfg.demoMode))
      })
      .catch(() => {})
  }, [])

  function set(key) {
    return (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (form.password.length < 8) {
      toast.error('Password must be at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      await register({ ...form, timezone })
      if (demo && demoMode) {
        try {
          await api('/demo/seed', { method: 'POST' })
        } catch {
          // demo data is optional
        }
      }
      toast.success('Account created. Welcome to PostPilot!')
      navigate('/app', { replace: true })
    } catch (err) {
      toast.error(err?.message || 'Could not create account')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      heading="A workspace that posts while you do other work."
      points={[
        'A free account with no card and no trial',
        'YouTube and Instagram connections included',
        demoMode
          ? 'Demo mode lets you try everything first'
          : 'Publish straight to your real YouTube and Instagram channels',
      ]}
    >
      <div className="auth-card-head">
        <h2>Make a free account</h2>
        <p>One login for the composer, calendar and uploader.</p>
      </div>

      <form onSubmit={onSubmit} className="stack">
        <label className="field">
          <span className="field-label">Name</span>
          <input
            required
            autoComplete="name"
            placeholder="Your name"
            value={form.name}
            onChange={set('name')}
          />
        </label>

        <label className="field">
          <span className="field-label">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={set('email')}
          />
        </label>

        <label className="field">
          <span className="field-label">
            Password <em>8+ characters</em>
          </span>
          <div className="input-eye">
            <input
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Create a password"
              value={form.password}
              onChange={set('password')}
            />
            <button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label="Show password">
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>

        <div className="tz-chip">
          <span>Time zone</span>
          <b>{timezone}</b>
        </div>

        {demoMode && (
          <label className="check-row">
            <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
            <span>
              <b>Add demo accounts + sample posts</b>
              <small>You can disconnect them any time.</small>
            </span>
            <Sparkles size={16} />
          </label>
        )}

        <button type="submit" className="btn wide" disabled={busy}>
          {busy ? <Spinner /> : <UserPlus size={17} />} {busy ? 'Creating account…' : 'Create free account'}
        </button>
      </form>

      <div className="auth-foot">
        <span>
          Already have an account? <Link to="/login">Log in</Link>
        </span>
      </div>

      <div className="auth-hint">
        Your data stays in the PocketBase instance running on this computer. Nothing is sent anywhere
        until you connect a real platform.
      </div>
    </AuthLayout>
  )
}
