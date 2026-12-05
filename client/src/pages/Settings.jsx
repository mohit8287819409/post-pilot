import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  Database,
  KeyRound,
  LogOut,
  Save,
  Server,
  Sparkles,
  Trash2,
  UserRound,
  Wand2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { pb } from '../lib/pb'
import { api } from '../lib/api'
import { Field, Modal, Spinner } from '../components/UI'

export default function SettingsPage() {
  const { user, updateProfile, logout } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: user?.name || '', bio: user?.bio || '' })
  const [pass, setPass] = useState({ current: '', next: '', confirm: '' })
  const [config, setConfig] = useState(null)
  const [busy, setBusy] = useState('')
  const [danger, setDanger] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [hasDemoAccounts, setHasDemoAccounts] = useState(false)

  useEffect(() => {
    api('/config').then(setConfig).catch(() => {})
    api('/accounts')
      .then(({ items }) => setHasDemoAccounts(items.some((a) => a.demo)))
      .catch(() => {})
  }, [])

  async function saveProfile(e) {
    e.preventDefault()
    setBusy('profile')
    try {
      await updateProfile({ name: form.name, bio: form.bio })
      toast.success('Profile updated')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function changePassword(e) {
    e.preventDefault()
    if (pass.next.length < 8) return toast.error('New password must be at least 8 characters.')
    if (pass.next !== pass.confirm) return toast.error('New passwords do not match.')
    setBusy('password')
    try {
      await pb.collection('users').update(user.id, {
        oldPassword: pass.current,
        password: pass.next,
        passwordConfirm: pass.confirm,
      })
      setPass({ current: '', next: '', confirm: '' })
      toast.success('Password changed')
    } catch (err) {
      toast.error(err.message || 'Could not change password')
    } finally {
      setBusy('')
    }
  }

  async function loadDemo() {
    setBusy('demo')
    try {
      await api('/demo/seed', { method: 'POST' })
      toast.success('Demo accounts and sample posts added')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function removeDemo() {
    setBusy('clean')
    try {
      const { items } = await api('/accounts')
      const demos = items.filter((a) => a.demo)
      for (const account of demos) {
        await api(`/accounts/${account.id}`, { method: 'DELETE' })
      }
      setHasDemoAccounts(false)
      toast.success(`${demos.length} demo account${demos.length === 1 ? '' : 's'} removed`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function deleteAccount() {
    if (confirmText !== 'DELETE') return toast.error('Type DELETE to confirm.')
    setBusy('delete')
    try {
      await api('/account', { method: 'DELETE' })
      logout()
      navigate('/', { replace: true })
      toast.success('Account deleted')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="settings-page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Your profile, security and workspace details.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-main">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <UserRound size={13} /> Profile
                </span>
                <h2>About you</h2>
              </div>
            </div>
            <form onSubmit={saveProfile} className="stack">
              <div className="two-col">
                <Field label="Name">
                  <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                </Field>
                <Field label="Email">
                  <input value={user?.email || ''} disabled />
                </Field>
              </div>
              <Field label="Bio" hint="Optional">
                <textarea
                  rows={3}
                  value={form.bio}
                  maxLength={500}
                  onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="A short line about you or your channel"
                />
              </Field>
              <div className="form-actions">
                <span className="muted small">
                  Time zone: <b>{user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone}</b>
                </span>
                <button className="btn" disabled={busy === 'profile'}>
                  {busy === 'profile' ? <Spinner /> : <Save size={16} />} Save profile
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <KeyRound size={13} /> Security
                </span>
                <h2>Change password</h2>
              </div>
            </div>
            <form onSubmit={changePassword} className="stack">
              <Field label="Current password">
                <input
                  type="password"
                  value={pass.current}
                  onChange={(e) => setPass((p) => ({ ...p, current: e.target.value }))}
                  required
                  autoComplete="current-password"
                />
              </Field>
              <div className="two-col">
                <Field label="New password">
                  <input
                    type="password"
                    value={pass.next}
                    onChange={(e) => setPass((p) => ({ ...p, next: e.target.value }))}
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="Confirm new password">
                  <input
                    type="password"
                    value={pass.confirm}
                    onChange={(e) => setPass((p) => ({ ...p, confirm: e.target.value }))}
                    required
                    autoComplete="new-password"
                  />
                </Field>
              </div>
              <div className="form-actions">
                <span />
                <button className="btn ghost" disabled={busy === 'password'}>
                  {busy === 'password' ? <Spinner /> : <Check size={16} />} Update password
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Sparkles size={13} /> Demo data
                </span>
                <h2>Try the workflow</h2>
              </div>
            </div>
            <p className="muted">
              {config?.demoMode
                ? 'Demo accounts let you publish without real API keys. Publishing is simulated and clearly labelled inside the app.'
                : 'Demo mode is off, so demo accounts cannot be created. Any demo accounts left over can still be removed here.'}
            </p>
            <div className="form-actions">
              <button className="btn ghost" onClick={removeDemo} disabled={Boolean(busy) || !hasDemoAccounts}>
                Remove demo accounts
              </button>
              {config?.demoMode && (
                <button className="btn" onClick={loadDemo} disabled={Boolean(busy)}>
                  {busy === 'demo' ? <Spinner /> : <Wand2 size={16} />} Load demo workspace
                </button>
              )}
            </div>
          </section>
        </div>

        <aside className="settings-side">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Server size={13} /> Workspace
                </span>
                <h2>Self-hosted</h2>
              </div>
            </div>
            <div className="kv">
              <span>Frontend</span>
              <b>{window.location.origin}</b>
            </div>
            <div className="kv">
              <span>API</span>
              <b>{window.location.origin}/api</b>
            </div>
            <div className="kv">
              <span>PocketBase</span>
              <b>{import.meta.env.VITE_PB_URL || 'http://127.0.0.1:8090'}</b>
            </div>
            <div className="kv">
              <span>Demo mode</span>
              <b>{config?.demoMode ? 'On' : 'Off'}</b>
            </div>
            <div className="kv">
              <span>Public media base</span>
              <b className="break">{config?.publicUrl || '—'}</b>
            </div>
            <div className="inline-note blue">
              <Database size={14} /> Data lives in <code>pb/pb_data</code>. Back up that folder.
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">Session</span>
                <h2>Log out</h2>
              </div>
            </div>
            <p className="muted">You can log back in with {user?.email}.</p>
            <button
              className="btn ghost wide"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              <LogOut size={16} /> Log out
            </button>
          </section>

          <section className="card danger-zone">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <AlertTriangle size={13} /> Danger zone
                </span>
                <h2>Delete account</h2>
              </div>
            </div>
            <p className="muted">
              This deletes your login, accounts, posts and media from this PocketBase instance. It cannot be
              undone.
            </p>
            <button className="btn danger ghost wide" onClick={() => setDanger(true)}>
              <Trash2 size={16} /> Delete my account
            </button>
          </section>
        </aside>
      </div>

      <Modal
        open={danger}
        onClose={() => {
          setDanger(false)
          setConfirmText('')
        }}
        title="Delete your account?"
        subtitle="All posts, connected accounts and uploaded media will be removed."
        width={460}
      >
        <div className="stack">
          <Field label="Type DELETE to confirm">
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" />
          </Field>
          <div className="confirm-actions">
            <button
              className="btn ghost"
              onClick={() => {
                setDanger(false)
                setConfirmText('')
              }}
            >
              Cancel
            </button>
            <button className="btn danger" onClick={deleteAccount} disabled={busy === 'delete'}>
              {busy === 'delete' ? <Spinner /> : <Trash2 size={16} />} Delete forever
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
