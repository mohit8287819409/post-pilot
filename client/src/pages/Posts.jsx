import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Edit3,
  ExternalLink,
  FileText,
  Filter,
  Image as ImageIcon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { api, mediaUrl } from '../lib/api'
import { fileKind, formatDateTime, relativeTime, truncate } from '../lib/format'
import { PlatformIcon } from '../components/Brand'
import { Badge, EmptyState, Modal, PageLoader, Spinner } from '../components/UI'

const TABS = [
  { id: 'all', label: 'All posts' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
  { id: 'failed', label: 'Issues' },
]

function statusTone(status) {
  return (
    {
      draft: 'muted',
      scheduled: 'blue',
      publishing: 'warn',
      published: 'good',
      partial: 'warn',
      failed: 'bad',
    }[status] || 'muted'
  )
}

export default function Posts() {
  const { fileToken } = useAuth()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [busy, setBusy] = useState('')

  async function load() {
    try {
      const data = await api('/posts')
      setPosts(data.items)
      if (detail) {
        setDetail(data.items.find((p) => p.id === detail.id) || null)
      }
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const counts = useMemo(() => {
    return {
      all: posts.length,
      scheduled: posts.filter((p) => p.status === 'scheduled').length,
      published: posts.filter((p) => p.status === 'published' || p.status === 'partial').length,
      draft: posts.filter((p) => p.status === 'draft').length,
      failed: posts.filter((p) => p.status === 'failed' || p.status === 'partial').length,
    }
  }, [posts])

  const filtered = useMemo(() => {
    let items = posts
    if (tab === 'scheduled') items = items.filter((p) => p.status === 'scheduled')
    if (tab === 'published') items = items.filter((p) => p.status === 'published' || p.status === 'partial')
    if (tab === 'draft') items = items.filter((p) => p.status === 'draft')
    if (tab === 'failed') items = items.filter((p) => p.status === 'failed' || p.status === 'partial')
    if (query.trim()) {
      const q = query.toLowerCase()
      items = items.filter((p) => `${p.title} ${p.content}`.toLowerCase().includes(q))
    }
    return items
  }, [posts, tab, query])

  async function retry(post) {
    setBusy(post.id)
    try {
      await api(`/posts/${post.id}/retry`, { method: 'POST' })
      toast.success('Retrying failed destinations…')
      await load()
      setDetail(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (!confirmDelete) return
    setBusy(confirmDelete.id)
    try {
      await api(`/posts/${confirmDelete.id}`, { method: 'DELETE' })
      toast.success('Post deleted')
      setConfirmDelete(null)
      setDetail(null)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  function openLink(post) {
    const target = (post.targets || []).find((t) => t.remote_url)
    if (target?.remote_url) window.open(target.remote_url, '_blank', 'noopener')
  }

  if (loading) return <PageLoader label="Loading posts…" />

  return (
    <div className="posts-page">
      <div className="page-head">
        <div>
          <h1>Posts</h1>
          <p>Everything you have written, queued or published.</p>
        </div>
        <Link to="/app/compose" className="btn">
          <Plus size={18} strokeWidth={3} /> New post
        </Link>
      </div>

      <div className="posts-toolbar">
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
              <span>{counts[t.id]}</span>
            </button>
          ))}
        </div>
        <div className="posts-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search caption or title…"
          />
          {query && (
            <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear">
              ×
            </button>
          )}
        </div>
      </div>

      {filtered.length ? (
        <div className="post-table card">
          <div className="post-table-head">
            <span>Post</span>
            <span>Platforms</span>
            <span>Status</span>
            <span>Date</span>
            <span />
          </div>
          {filtered.map((post) => {
            const first = post.media?.[0]
            const kind = first ? fileKind(first) : null
            const url = first ? mediaUrl(post, first, fileToken) : ''
            return (
              <div key={post.id} className="post-row" onClick={() => setDetail(post)}>
                <div className="post-cell post-main">
                  <div className={`post-thumb ${kind || 'empty'}`}>
                    {kind === 'image' ? (
                      <img src={url} alt="" />
                    ) : kind === 'video' ? (
                      <video src={url} muted preload="metadata" />
                    ) : (
                      <FileText size={19} />
                    )}
                    {kind === 'video' && (
                      <span className="thumb-type">
                        <Video size={11} />
                      </span>
                    )}
                  </div>
                  <div className="post-title">
                    <b>{post.title || truncate(post.content, 58) || 'Untitled post'}</b>
                    <span>{truncate(post.content, 96) || 'No caption'}</span>
                    <div className="post-title-meta">
                      <span>{relativeTime(post.created)}</span>
                      {post.targets?.length > 0 && <span>{post.targets.length} destination(s)</span>}
                    </div>
                  </div>
                </div>

                <div className="post-cell post-pfs">
                  {(post.targets || []).length ? (
                    (post.targets || []).map((t) => <PlatformIcon key={t.id} platform={t.platform} size={30} />)
                  ) : (
                    <span className="muted small">None</span>
                  )}
                </div>

                <div className="post-cell">
                  <Badge tone={statusTone(post.status)} dot>
                    {post.status}
                  </Badge>
                </div>

                <div className="post-cell post-date">
                  {post.status === 'scheduled' ? (
                    <>
                      <b>{formatDateTime(post.scheduled_at)}</b>
                      <span>{relativeTime(post.scheduled_at)}</span>
                    </>
                  ) : post.published_at ? (
                    <>
                      <b>{formatDateTime(post.published_at)}</b>
                      <span>{relativeTime(post.published_at)}</span>
                    </>
                  ) : (
                    <>
                      <b>{formatDateTime(post.created)}</b>
                      <span>Created</span>
                    </>
                  )}
                </div>

                <div className="post-cell post-actions" onClick={(e) => e.stopPropagation()}>
                  {(post.status === 'failed' || post.status === 'partial') && (
                    <button className="icon-btn" title="Retry" onClick={() => retry(post)} disabled={busy === post.id}>
                      {busy === post.id ? <Spinner size={15} /> : <RefreshCw size={16} />}
                    </button>
                  )}
                  {post.status === 'draft' && (
                    <Link to={`/app/compose?draft=${post.id}`} className="icon-btn" title="Edit">
                      <Edit3 size={16} />
                    </Link>
                  )}
                  {post.status === 'published' && (
                    <button className="icon-btn" title="Open post" onClick={() => openLink(post)}>
                      <ExternalLink size={16} />
                    </button>
                  )}
                  <button className="icon-btn" title="Details" onClick={() => setDetail(post)}>
                    <MoreHorizontal size={17} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon={Filter}
          title={query ? 'No matching posts' : 'Nothing here yet'}
          text={query ? 'Try a different search.' : 'Create your first post and it will show up here.'}
          action={
            <Link to="/app/compose" className="btn small">
              <Plus size={16} /> Create post
            </Link>
          }
        />
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.title || 'Post details'}
        subtitle={detail ? `Created ${formatDateTime(detail.created)}` : ''}
        width={680}
      >
        {detail && (
          <div className="detail">
            <p className="detail-caption">{detail.content || 'No caption'}</p>

            {detail.media?.length > 0 && (
              <div className="detail-media">
                {detail.media.map((name) => {
                  const url = mediaUrl(detail, name, fileToken)
                  return fileKind(name) === 'video' ? (
                    <video key={name} src={url} controls />
                  ) : (
                    <img key={name} src={url} alt="" />
                  )
                })}
              </div>
            )}

            <div className="detail-meta">
              <Badge tone={statusTone(detail.status)} dot>
                {detail.status}
              </Badge>
              {detail.scheduled_at && (
                <span>
                  <CalendarClock size={14} /> {formatDateTime(detail.scheduled_at)}
                </span>
              )}
              {detail.published_at && (
                <span>
                  <CheckCircle2 size={14} /> {formatDateTime(detail.published_at)}
                </span>
              )}
            </div>

            <h3 className="detail-sub">Destinations</h3>
            <div className="targets">
              {(detail.targets || []).map((target) => (
                <div key={target.id} className="target">
                  <PlatformIcon platform={target.platform} size={34} />
                  <div className="target-main">
                    <b>{target.platform}</b>
                    <span>
                      {target.status === 'published'
                        ? 'Published successfully'
                        : target.error || 'Waiting to publish'}
                    </span>
                  </div>
                  <Badge tone={statusTone(target.status)} dot>
                    {target.status}
                  </Badge>
                  {target.remote_url && (
                    <a href={target.remote_url} target="_blank" rel="noreferrer" className="icon-btn" title="Open">
                      <ArrowUpRight size={16} />
                    </a>
                  )}
                </div>
              ))}
              {(detail.targets || []).length === 0 && (
                <p className="muted">No destinations selected yet. Continue editing to add them.</p>
              )}
            </div>

            {detail.last_error && (
              <div className="inline-note red">
                <CircleAlert size={15} /> {detail.last_error}
              </div>
            )}

            <div className="detail-actions">
              {(detail.status === 'failed' || detail.status === 'partial') && (
                <button className="btn" onClick={() => retry(detail)} disabled={busy === detail.id}>
                  {busy === detail.id ? <Spinner /> : <RefreshCw size={16} />} Retry failed
                </button>
              )}
              {(detail.status === 'draft' || detail.status === 'scheduled') && (
                <Link to={`/app/compose?draft=${detail.id}`} className="btn">
                  <Edit3 size={16} /> Edit & reschedule
                </Link>
              )}
              <button className="btn danger ghost" onClick={() => setConfirmDelete(detail)}>
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete this post?"
        subtitle="This removes the post and its schedule from PostPilot. Already-published posts stay on the platform."
        width={440}
      >
        <div className="confirm-actions">
          <button className="btn ghost" onClick={() => setConfirmDelete(null)}>
            Cancel
          </button>
          <button className="btn danger" onClick={remove} disabled={Boolean(busy)}>
            {busy ? <Spinner /> : <Trash2 size={16} />} Delete post
          </button>
        </div>
      </Modal>
    </div>
  )
}
