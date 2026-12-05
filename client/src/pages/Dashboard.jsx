import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Flame,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  Plus,
  Send,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { formatDate, formatDateTime, formatNumber, greeting, relativeTime } from '../lib/format'
import { PlatformIcon } from '../components/Brand'
import { Badge, EmptyState, Skeleton, Spinner } from '../components/UI'

function StatCard({ icon: Icon, label, value, sub, tone, to }) {
  const inner = (
    <>
      <span className={`stat-ico ${tone}`}>
        <Icon size={20} />
      </span>
      <div>
        <span className="stat-label">{label}</span>
        <b className="stat-value">{value}</b>
        {sub && <span className="stat-sub">{sub}</span>}
      </div>
    </>
  )
  return to ? (
    <Link to={to} className="stat-card">
      {inner}
    </Link>
  ) : (
    <div className="stat-card">{inner}</div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)
  const [quick, setQuick] = useState('')
  const [seeding, setSeeding] = useState(false)
  const [config, setConfig] = useState(null)

  const load = useCallback(async () => {
    try {
      const [me, stats, posts, acc, act, cfg] = await Promise.all([
        api('/me'),
        api('/stats'),
        api('/posts'),
        api('/accounts'),
        api('/activity'),
        api('/config'),
      ])
      setData({ me, stats, posts: posts.items })
      setAccounts(acc.items)
      setActivity(act.items)
      setConfig(cfg)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const upcoming = useMemo(() => {
    return (data?.posts || [])
      .filter((p) => p.status === 'scheduled')
      .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at))
      .slice(0, 4)
  }, [data])

  const recent = useMemo(() => {
    return (data?.posts || [])
      .filter((p) => p.status === 'published' || p.status === 'partial' || p.status === 'failed')
      .slice(0, 4)
  }, [data])

  const week = data?.stats?.week || []
  const weekMax = Math.max(1, ...week.map((d) => d.count))

  async function loadDemo() {
    setSeeding(true)
    try {
      await api('/demo/seed', { method: 'POST' })
      toast.success('Demo workspace ready')
      setLoading(true)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSeeding(false)
    }
  }

  if (loading) {
    return (
      <div className="dash">
        <div className="dash-head">
          <Skeleton style={{ width: 280, height: 42 }} />
          <Skeleton style={{ width: 140, height: 42 }} />
        </div>
        <div className="stats-row">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} style={{ height: 112, borderRadius: 20 }} />
          ))}
        </div>
        <div className="dash-grid">
          <Skeleton style={{ height: 320, borderRadius: 20 }} />
          <Skeleton style={{ height: 320, borderRadius: 20 }} />
        </div>
      </div>
    )
  }

  const stats = data?.stats || {}
  const firstName = (user?.name || user?.email?.split('@')[0] || 'Creator').split(' ')[0]

  return (
    <div className="dash">
      <div className="dash-head">
        <div>
          <span className="dash-date">{formatDate(new Date(), { weekday: 'long' })}</span>
          <h1>
            {greeting()}, {firstName} <span className="wave">👋</span>
          </h1>
          <p>
            {stats.scheduled
              ? `${stats.scheduled} post${stats.scheduled > 1 ? 's' : ''} waiting in your queue.`
              : 'Your queue is clear. Want to make something new?'}
          </p>
        </div>
        <Link to="/app/compose" className="btn">
          <Plus size={18} strokeWidth={3} /> Create post
        </Link>
      </div>

      {!accounts.length && config?.demoMode && (
        <div className="demo-banner">
          <span className="demo-banner-ico">
            <Sparkles size={20} />
          </span>
          <div>
            <b>Try everything without API keys</b>
            <p>
              Load demo YouTube and Instagram accounts plus a few sample posts. Publishing is simulated,
              so you can click through the whole flow first.
            </p>
          </div>
          <button className="btn ghost" onClick={loadDemo} disabled={seeding}>
            {seeding ? <Spinner /> : <Wand2 size={17} />} Load demo
          </button>
        </div>
      )}

      <div className="stats-row">
        <StatCard
          icon={Send}
          label="Total posts"
          value={formatNumber(stats.posts)}
          sub="All time"
          tone="y"
          to="/app/posts"
        />
        <StatCard
          icon={CheckCircle2}
          label="Published"
          value={formatNumber(stats.published)}
          sub="Went out successfully"
          tone="g"
          to="/app/posts"
        />
        <StatCard
          icon={CalendarClock}
          label="Scheduled"
          value={formatNumber(stats.scheduled)}
          sub="In the queue"
          tone="b"
          to="/app/calendar"
        />
        <StatCard
          icon={Link2}
          label="Connected"
          value={formatNumber(accounts.length)}
          sub="Accounts linked"
          tone="p"
          to="/app/accounts"
        />
      </div>

      <div className="dash-grid">
        <div className="dash-main">
          <section className="card quick-card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Zap size={13} /> Quick post
                </span>
                <h2>What are you posting today?</h2>
              </div>
              <span className="quick-count">{quick.length}/2200</span>
            </div>
            <textarea
              className="quick-input"
              rows={3}
              placeholder="Start with a caption… you can add media and pick platforms next."
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  navigate(`/app/compose?text=${encodeURIComponent(quick)}`)
                }
              }}
            />
            <div className="quick-foot">
              <div className="quick-pfs">
                {accounts.length ? (
                  Array.from(new Set(accounts.map((a) => a.platform))).map((p) => (
                    <span key={p} className="mini-pf">
                      <PlatformIcon platform={p} size={28} />
                    </span>
                  ))
                ) : (
                  <span className="muted small">Connect accounts to choose platforms</span>
                )}
              </div>
              <div className="quick-actions">
                <button
                  className="btn ghost small"
                  onClick={() => navigate(`/app/compose?text=${encodeURIComponent(quick)}`)}
                >
                  Add media
                </button>
                <button
                  className="btn small"
                  onClick={() => navigate(`/app/compose?text=${encodeURIComponent(quick)}`)}
                >
                  Continue <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Flame size={13} /> Last 7 days
                </span>
                <h2>Posting activity</h2>
              </div>
              <Link to="/app/calendar" className="text-link">
                Open calendar <ArrowRight size={14} />
              </Link>
            </div>
            <div className="chart">
              {week.map((day) => (
                <div key={day.date} className="chart-col">
                  <span className="chart-value">{day.count || ''}</span>
                  <div className="chart-track">
                    <div
                      className={`chart-bar ${day.count ? 'has' : ''}`}
                      style={{ height: `${Math.max(6, (day.count / weekMax) * 100)}%` }}
                    />
                  </div>
                  <span className="chart-label">
                    {new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Clock3 size={13} /> Up next
                </span>
                <h2>Queue</h2>
              </div>
              <Link to="/app/posts" className="text-link">
                All posts <ArrowRight size={14} />
              </Link>
            </div>
            {upcoming.length ? (
              <div className="queue">
                {upcoming.map((post) => (
                  <div key={post.id} className="queue-item">
                    <div className="queue-when">
                      <b>{formatDate(post.scheduled_at)}</b>
                      <span>{new Date(post.scheduled_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
                    </div>
                    <div className="queue-body">
                      <b>{post.title || post.content?.slice(0, 52) || 'Untitled post'}</b>
                      <div className="queue-pfs">
                        {(post.targets || []).map((t) => (
                          <PlatformIcon key={t.id} platform={t.platform} size={22} />
                        ))}
                        {(post.targets || []).length === 0 && <span className="muted small">No targets</span>}
                      </div>
                    </div>
                    <Badge tone="blue" dot>
                      Scheduled
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="Nothing queued"
                text="Schedule a post and it will appear here."
                action={
                  <Link to="/app/compose" className="btn ghost small">
                    Schedule something
                  </Link>
                }
              />
            )}
          </section>

          {recent.length > 0 && (
            <section className="card">
              <div className="card-head">
                <div>
                  <span className="card-kicker">
                    <CheckCircle2 size={13} /> History
                  </span>
                  <h2>Recently published</h2>
                </div>
              </div>
              <div className="recent-list">
                {recent.map((post) => (
                  <div key={post.id} className="recent-item">
                    <span className={`recent-ico ${post.status}`}>
                      {post.status === 'failed' ? <CircleAlert size={16} /> : <CheckCircle2 size={16} />}
                    </span>
                    <div>
                      <b>{post.title || post.content?.slice(0, 46) || 'Untitled post'}</b>
                      <span>{relativeTime(post.published_at || post.updated)}</span>
                    </div>
                    <div className="recent-pfs">
                      {(post.targets || []).map((t) => (
                        <PlatformIcon key={t.id} platform={t.platform} size={22} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="dash-side">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Link2 size={13} /> Destinations
                </span>
                <h2>Connected</h2>
              </div>
              <Link to="/app/accounts" className="icon-btn" title="Manage accounts">
                <Plus size={18} />
              </Link>
            </div>
            {accounts.length ? (
              <div className="accounts-mini">
                {accounts.slice(0, 4).map((account) => (
                  <div key={account.id} className="account-mini">
                    <PlatformIcon platform={account.platform} size={34} />
                    <div>
                      <b>{account.account_name}</b>
                      <span>
                        {account.platform === 'youtube' ? 'YouTube channel' : 'Instagram'}
                        {account.demo ? ' · demo' : ''}
                      </span>
                    </div>
                    <span className="online-dot" />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Link2}
                title="No accounts yet"
                text="Connect a real channel or use demo accounts."
                action={
                  <Link to="/app/accounts" className="btn ghost small">
                    Open accounts
                  </Link>
                }
              />
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <LayoutDashboard size={13} /> Activity
                </span>
                <h2>Latest</h2>
              </div>
            </div>
            {activity.length ? (
              <div className="activity">
                {activity.slice(0, 6).map((item) => (
                  <div key={item.id} className="activity-item">
                    <span className={`activity-dot ${item.kind}`} />
                    <div>
                      <b>{item.message}</b>
                      <span>{relativeTime(item.created)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={Zap} title="No activity yet" text="Publishing and account events will show here." />
            )}
          </section>

          <section className="card side-tip">
            <span className="side-tip-ico">
              <ImageIcon size={20} />
            </span>
            <h3>Tip: one video, two formats</h3>
            <p>
              Upload a vertical video once and select YouTube + Instagram. We upload the full video to
              YouTube and publish it as a reel on Instagram.
            </p>
            <Link to="/app/compose" className="text-link">
              Try it <ArrowRight size={14} />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
