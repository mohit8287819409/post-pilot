import { useEffect, useState } from 'react'
import { Shield, Users, Activity, Video, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

export default function Admin() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await api('/admin/overview')
      setData(res)
    } catch (e) {
      setError(e.message || 'Failed to load admin data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  if (!user?.is_admin) {
    return <div className="card"><h2>Admin access required</h2><p className="muted">This page is only for admins.</p></div>
  }

  return (
    <div className="page" style={{ display: 'grid', gap: 16 }}>
      <div className="page-head">
        <div>
          <p className="eyebrow"><Shield size={14} /> Admin</p>
          <h1>Admin panel</h1>
          <p className="muted">Users, plans, and agent runs. (PocketBase admin UI: {import.meta.env.VITE_PB_URL || 'http://127.0.0.1:8090'}/_/)</p>
        </div>
        <button className="btn ghost" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</button>
      </div>

      {error && <div className="card" style={{ color: '#b42318' }}>{error}</div>}
      {loading && <div className="card">Loading...</div>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12 }}>
            <Stat icon={<Users size={18} />} label="Users" value={data.totals.users} />
            <Stat icon={<Activity size={18} />} label="Agent runs" value={data.totals.runs} />
            <Stat icon={<Video size={18} />} label="Posts" value={data.totals.posts} />
            <Stat icon={<Shield size={18} />} label="Connected accounts" value={data.totals.accounts} />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Users</h3>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>{['Email','Name','Plan','Status','Runs','Posts','Accounts','Admin','Created'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td style={td}>{u.email}</td>
                      <td style={td}>{u.name || '—'}</td>
                      <td style={td}>{u.plan}</td>
                      <td style={td}>{u.plan_status}</td>
                      <td style={td}>{u.runs}</td>
                      <td style={td}>{u.posts}</td>
                      <td style={td}>{u.accounts}</td>
                      <td style={td}>{u.is_admin ? 'yes' : ''}</td>
                      <td style={td}>{String(u.created || '').slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent agent runs</h3>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>{['Status','Title / Topic','User','Duration','Size','Created','Error'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {data.runs.map((r) => (
                    <tr key={r.id}>
                      <td style={td}>{r.status}</td>
                      <td style={td}>{r.title || r.topic || '—'}</td>
                      <td style={td}><code style={{ fontSize: 11 }}>{r.user}</code></td>
                      <td style={td}>{r.video_duration ? `${Math.round(r.video_duration)}s` : '—'}</td>
                      <td style={td}>{r.video_size ? `${Math.round(r.video_size/1024)} KB` : '—'}</td>
                      <td style={td}>{String(r.created || '').replace('T', ' ').slice(0, 16)}</td>
                      <td style={{ ...td, color: r.error ? '#b42318' : undefined, maxWidth: 320 }}>{r.error || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ icon, label, value }) {
  return (
    <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <div style={{ opacity: 0.7 }}>{icon}</div>
      <div><div className="muted" style={{ fontSize: 12 }}>{label}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div></div>
    </div>
  )
}

const th = { textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #e5e7eb', fontSize: 12, color: '#666' }
const td = { padding: '8px 10px', borderBottom: '1px solid #f0f0f0', fontSize: 13, verticalAlign: 'top' }
