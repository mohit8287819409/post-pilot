import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { AuthLayout } from '../components/AuthLayout'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/UI'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await login(email, password)
      toast.success('Welcome back!')
      navigate(location.state?.from || '/app', { replace: true })
    } catch (err) {
      toast.error(err?.message || 'Could not log in')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout heading="Everything you need to keep posting.">
      <div className="auth-card-head">
        <h2>Welcome back</h2>
        <p>Log in to your workspace.</p>
      </div>

      <form onSubmit={onSubmit} className="stack">
        <label className="field">
          <span className="field-label">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field-label">Password</span>
          <div className="input-eye">
            <input
              type={show ? 'text' : 'password'}
              required
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label="Show password">
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>

        <button type="submit" className="btn wide" disabled={busy}>
          {busy ? <Spinner /> : <LogIn size={17} />} {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <div className="auth-foot">
        <Link to="/login">Forgot your password?</Link>
        <span>
          New here? <Link to="/register">Make a free account</Link>
        </span>
      </div>

      <div className="auth-hint">
        <b>First run?</b> PocketBase admin is <code>admin@postpilot.local</code> /{' '}
        <code>PostPilot123!</code>. Create a normal account with the register page.
      </div>
    </AuthLayout>
  )
}
