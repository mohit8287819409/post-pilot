import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { formatDate, formatTime, relativeTime } from '../lib/format'
import { PlatformIcon } from '../components/Brand'
import { Badge, EmptyState, Modal, PageLoader } from '../components/UI'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dateKey(value) {
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function CalendarPage() {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    api('/posts')
      .then((data) => setPosts(data.items))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false))
  }, [])

  const byDate = useMemo(() => {
    const map = new Map()
    for (const post of posts) {
      const date = post.scheduled_at || post.published_at || post.created
      if (!date) continue
      const key = dateKey(date)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(post)
    }
    return map
  }, [posts])

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const start = new Date(first)
    start.setDate(start.getDate() - start.getDay())
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return d
    })
  }, [cursor])

  const todayKey = dateKey(new Date())
  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const upcoming = useMemo(() => {
    return posts
      .filter((p) => p.status === 'scheduled' && p.scheduled_at)
      .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at))
      .slice(0, 5)
  }, [posts])

  function move(delta) {
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  }

  const selectedPosts = selected ? byDate.get(dateKey(selected)) || [] : []

  if (loading) return <PageLoader label="Loading your calendar…" />

  return (
    <div className="calendar-page">
      <div className="page-head">
        <div>
          <h1>Calendar</h1>
          <p>Every scheduled and published post in one place.</p>
        </div>
        <Link to="/app/compose" className="btn">
          <Plus size={18} strokeWidth={3} /> New post
        </Link>
      </div>

      <div className="cal-grid">
        <section className="card cal-card">
          <div className="cal-head">
            <div className="cal-title">
              <button className="icon-btn" onClick={() => move(-1)} aria-label="Previous month">
                <ChevronLeft size={20} />
              </button>
              <h2>{monthLabel}</h2>
              <button className="icon-btn" onClick={() => move(1)} aria-label="Next month">
                <ChevronRight size={20} />
              </button>
            </div>
            <div className="cal-actions">
              <button
                className="btn ghost small"
                onClick={() => {
                  const n = new Date()
                  setCursor(new Date(n.getFullYear(), n.getMonth(), 1))
                }}
              >
                Today
              </button>
              <Link to="/app/compose" className="btn ghost small">
                <CalendarPlus size={16} /> Schedule
              </Link>
            </div>
          </div>

          <div className="cal-week">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="cal-days">
            {cells.map((day) => {
              const key = dateKey(day)
              const items = byDate.get(key) || []
              const outside = day.getMonth() !== cursor.getMonth()
              const isToday = key === todayKey
              return (
                <button
                  key={key}
                  className={`cal-day ${outside ? 'outside' : ''} ${isToday ? 'today' : ''} ${
                    items.length ? 'has' : ''
                  }`}
                  onClick={() => setSelected(day)}
                >
                  <span className="cal-num">{day.getDate()}</span>
                  <div className="cal-events">
                    {items.slice(0, 2).map((post) => (
                      <span key={post.id} className={`cal-event ${post.status}`}>
                        <span className="cal-event-time">
                          {post.scheduled_at ? formatTime(post.scheduled_at) : 'Posted'}
                        </span>
                        <span className="cal-event-title">
                          {post.title || post.content?.slice(0, 26) || 'Untitled'}
                        </span>
                      </span>
                    ))}
                    {items.length > 2 && <span className="cal-more">+{items.length - 2} more</span>}
                  </div>
                </button>
              )
            })}
          </div>

          <div className="cal-legend">
            <span>
              <i className="legend-dot blue" /> Scheduled
            </span>
            <span>
              <i className="legend-dot good" /> Published
            </span>
            <span>
              <i className="legend-dot bad" /> Failed
            </span>
            <span>
              <i className="legend-dot muted" /> Draft
            </span>
          </div>
        </section>

        <aside className="cal-side">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Clock3 size={13} /> Up next
                </span>
                <h2>Queued posts</h2>
              </div>
            </div>
            {upcoming.length ? (
              <div className="upcoming">
                {upcoming.map((post) => (
                  <div key={post.id} className="upcoming-item">
                    <span className="upcoming-date">
                      <b>{new Date(post.scheduled_at).getDate()}</b>
                      <span>
                        {new Date(post.scheduled_at).toLocaleDateString(undefined, { month: 'short' })}
                      </span>
                    </span>
                    <div>
                      <b>{post.title || post.content?.slice(0, 34) || 'Untitled post'}</b>
                      <span>
                        {formatTime(post.scheduled_at)} · {relativeTime(post.scheduled_at)}
                      </span>
                      <div className="upcoming-pfs">
                        {(post.targets || []).map((t) => (
                          <PlatformIcon key={t.id} platform={t.platform} size={18} />
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="No scheduled posts"
                text="Pick a time in the composer and it will appear here."
                action={
                  <Link to="/app/compose" className="btn ghost small">
                    Schedule one
                  </Link>
                }
              />
            )}
          </section>

          <section className="card cal-tip">
            <span className="side-tip-ico">
              <CalendarDays size={19} />
            </span>
            <h3>Best time to post?</h3>
            <p>
              Consistency beats perfect timing. Pick two slots a week, schedule them, and keep the
              queue full for a month.
            </p>
          </section>
        </aside>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? formatDate(selected, { weekday: 'long' }) : ''}
        subtitle={`${selectedPosts.length} post${selectedPosts.length === 1 ? '' : 's'} on this day`}
        width={620}
      >
        {selectedPosts.length ? (
          <div className="day-list">
            {selectedPosts.map((post) => (
              <div key={post.id} className="day-post">
                <div className="day-post-time">
                  {post.scheduled_at ? formatTime(post.scheduled_at) : formatTime(post.published_at)}
                </div>
                <div className="day-post-body">
                  <b>{post.title || post.content?.slice(0, 70) || 'Untitled post'}</b>
                  <p>{post.content?.slice(0, 140)}</p>
                  <div className="day-post-meta">
                    <Badge tone={post.status === 'published' ? 'good' : post.status === 'failed' ? 'bad' : 'blue'}>
                      {post.status}
                    </Badge>
                    {(post.targets || []).map((t) => (
                      <PlatformIcon key={t.id} platform={t.platform} size={20} />
                    ))}
                  </div>
                </div>
                <Link to="/app/posts" className="icon-btn" title="Open posts">
                  <ArrowRight size={17} />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Send}
            title="Nothing on this day"
            text="You can schedule a post for this date."
            action={
              <Link to="/app/compose" className="btn small" onClick={() => setSelected(null)}>
                Create post
              </Link>
            }
          />
        )}
      </Modal>
    </div>
  )
}
