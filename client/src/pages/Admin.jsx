import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import {
  Shield,
  Users,
  Activity,
  Video,
  RefreshCw,
  CreditCard,
  LayoutDashboard,
  Settings,
  Send,
  WalletCards,
  Monitor,
  Bell,
  DollarSign,
  TrendingUp,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

export default function Admin() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  if (!user?.is_admin) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-xl mx-auto bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-bold text-gray-800">Admin Access Required</h2>
          <p className="text-gray-600 mt-2">This page is only for admins.</p>
        </div>
      </div>
    )
  }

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

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading admin data...</div>
  }

  const th = { textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #e5e7eb', fontSize: 12, color: '#666' }
  const td = { padding: '8px 10px', borderBottom: '1px solid #f0f0f0', fontSize: 13, verticalAlign: 'top' }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="border-b border-gray-200 bg-white sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-blue-600" />
            <div>
              <h1 className="text-lg font-bold text-gray-800">Admin Dashboard</h1>
              <p className="text-xs text-gray-500">PostPilot Premium Control Panel</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} disabled={loading} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded flex items-center gap-2">
              <RefreshCw className="h-4 w-4" /> {loading ? 'Loading...' : 'Refresh'}
            </button>
            <Link className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded" to="/app">
              Back to App
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">{error}</div>
        )}

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-white p-5 rounded-lg shadow border border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase font-semibold">Total Users</p>
                    <p className="text-2xl font-bold text-gray-800">{data.totals.users}</p>
                  </div>
                  <Users className="h-6 w-6 text-blue-500" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-lg shadow border border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase font-semibold">Agent Runs</p>
                    <p className="text-2xl font-bold text-gray-800">{data.totals.runs}</p>
                  </div>
                  <Activity className="h-6 w-6 text-purple-500" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-lg shadow border border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase font-semibold">Posts Uploaded</p>
                    <p className="text-2xl font-bold text-gray-800">{data.totals.posts}</p>
                  </div>
                  <Send className="h-6 w-6 text-green-500" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-lg shadow border border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase font-semibold">Connected Accounts</p>
                    <p className="text-2xl font-bold text-gray-800">{data.totals.accounts}</p>
                  </div>
                  <WalletCards className="h-6 w-6 text-orange-500" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <Monitor className="h-5 w-5" /> Recent Agent Runs
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {['Status', 'Title / Topic', 'User', 'Duration', 'Size', 'Created', 'Error'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.runs.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs ${
                              r.status === 'published'
                                ? 'bg-green-100 text-green-700'
                                : r.status === 'preview'
                                  ? 'bg-yellow-100 text-yellow-700'
                                  : r.status === 'failed'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">{r.title || r.topic || '—'}</td>
                        <td className="px-4 py-3"><code className="text-xs">{r.user}</code></td>
                        <td className="px-4 py-3">{r.video_duration ? `${Math.round(r.video_duration)}s` : '—'}</td>
                        <td className="px-4 py-3">{r.video_size ? `${Math.round(r.video_size / 1024)} KB` : '—'}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">{String(r.created || '').replace('T', ' ').slice(0, 16)}</td>
                        <td className="px-4 py-3 text-xs text-gray-400 max-w-[200px] truncate">{r.error || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                <Users className="h-5 w-5" /> Users Management
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Email', 'Name', 'Plan', 'Status', 'Runs', 'Posts', 'Accounts', 'Admin', 'Created'].map(
                      (h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">{u.email}</td>
                      <td className="px-4 py-3">{u.name || '—'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 rounded-full text-xs ${
                            u.plan === 'studio'
                              ? 'bg-purple-100 text-purple-700'
                              : u.plan === 'creator'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {u.plan || 'free'}
                        </span>
                      </td>
                      <td className="px-4 py-3">{u.plan_status || 'active'}</td>
                      <td className="px-4 py-3">{u.runs}</td>
                      <td className="px-4 py-3">{u.posts}</td>
                      <td className="px-4 py-3">{u.accounts}</td>
                      <td className="px-4 py-3">{u.is_admin ? 'Yes' : 'No'}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{String(u.created || '').slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Billing / Plans Tab */}
        {activeTab === 'billing' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              {['free', 'creator', 'studio'].map((planId) => (
                <div key={planId} className={`bg-white rounded-lg shadow border border-gray-100 p-6 ${
                  planId === 'studio' ? 'border-blue-200 ring-1 ring-blue-500/20' : ''
                }`}>
                  <h3 className="text-lg font-bold text-gray-800 mb-2">
                    {planId === 'free' ? 'Starter' : planId === 'creator' ? 'Creator' : 'Studio'}
                  </h3>
                  <div className="text-3xl font-bold text-gray-800 mb-4">
                    ₹{planId === 'free' ? '0' : planId === 'creator' ? '499' : '999'} / month
                  </div>
                  <ul className="space-y-2 text-sm text-gray-600 mb-6">
                    <li>AI videos per month</li>
                    <li>YouTube + Instagram upload</li>
                    <li>Auto Pilot scheduler</li>
                    <li>Custom branding</li>
                  </ul>
                  <button className="w-full py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition">
                    Manage Plan
                  </button>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <DollarSign className="h-5 w-5" /> Billing Overview
                </h3>
              </div>
              <p className="p-6 text-gray-500 text-center">Billing data will appear here once users subscribe.</p>
            </div>
          </>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-lg shadow border border-gray-100 p-8">
            <h3 className="text-lg font-bold text-gray-800 mb-6">System Settings</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded border border-gray-100">
                <div>
                  <p className="font-medium text-gray-800">Demo Mode</p>
                  <p className="text-xs text-gray-500">Allow new users to try demo data</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded border border-gray-100">
                <div>
                  <p className="font-medium text-gray-800">Max Concurrent Renders</p>
                  <p className="text-xs text-gray-500">Limit simultaneous video rendering</p>
                </div>
                <input type="number" value={1} className="w-20 p-1 border border-gray-300 rounded text-sm" />
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded border border-gray-100">
                <div>
                  <p className="font-medium text-gray-800">Daily Video Gen Cap (seconds)</p>
                  <p className="text-xs text-gray-500">Per-user daily video generation limit</p>
                </div>
                <input type="number" value={120} className="w-20 p-1 border border-gray-300 rounded text-sm" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
