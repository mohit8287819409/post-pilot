import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { AuthLayout } from '../components/AuthLayout'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/UI'

export default function Login() {
  const { login, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const error = params.get('error')
    if (error) {
      const map = {
        not_configured: 'Google login is not configured. Please contact support.',
        invalid_state: 'Invalid login state. Please try again.',
        invalid_pkce: 'Login session expired. Please try again.',
        missing_code: 'Missing authorization code.',
        rate_limited: 'Too many requests. Try again later.',
        'This Google account is linked to a different PostPilot account.': 'This Google account is linked to a different PostPilot account.',
      }
      toast.error(map[error] || 'Google login failed: ' + error)
      window.history.replaceState({}, document.title, window.location.pathname)
    }
  }, [])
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

      <div style={{ marginBottom: 16 }}>
  <button type="button" className="btn wide" disabled={busy} onClick={loginWithGoogle}>
    <svg style={{ width: 20, height: 20, marginRight: 8, verticalAlign: 'middle' }} viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.26-.63-.4-1.33-.4-2.09s.14-1.46.4-2.09h4.19c.1.63.11 1.28.09 1.92l-2.36 1.76v.41z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.57 4.16 1.48l2.36-1.76C16.72 3.66 14.42 2 12 2 7.7 2 3.99 4.47 2.18 8.09h3.57c.98-2.6 3.36-4.53 6.25-4.53z"/>
    </svg>
    Continue with Google
  </button>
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


    </AuthLayout>
  )
}
