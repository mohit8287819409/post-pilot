import { useEffect, useState } from 'react'
import { Heart, MessageCircle, Send, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { Avatar } from '../../components/Brand'
import { Badge, EmptyState, PageLoader, Spinner } from '../../components/UI'
import { relativeTime } from '../../lib/format'

export default function CommunityTool() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState([])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState('')
  const [openThread, setOpenThread] = useState(null)
  const [replies, setReplies] = useState([])
  const [replyText, setReplyText] = useState('')

  async function load() {
    try {
      const data = await api('/tools/community')
      setItems(data.items)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function createPost() {
    if (!title.trim() || !body.trim()) {
      toast.error('Add a title and some detail.')
      return
    }
    setBusy('create')
    try {
      await api('/tools/community', {
        method: 'POST',
        body: {
          title,
          body,
          tags: tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        },
      })
      setTitle('')
      setBody('')
      setTags('')
      toast.success('Question posted')
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function toggleLike(post) {
    try {
      const data = await api(`/tools/community/${post.id}/like`, { method: 'POST' })
      setItems((current) =>
        current.map((item) =>
          item.id === post.id ? { ...item, likedByMe: data.liked, likes_count: data.likes_count } : item,
        ),
      )
    } catch (err) {
      toast.error(err.message)
    }
  }

  async function openReplies(post) {
    if (openThread === post.id) {
      setOpenThread(null)
      setReplies([])
      return
    }
    setOpenThread(post.id)
    try {
      const data = await api(`/tools/community/${post.id}/replies`)
      setReplies(data.items)
    } catch (err) {
      toast.error(err.message)
    }
  }

  async function addReply(post) {
    if (!replyText.trim()) return
    setBusy('reply')
    try {
      await api(`/tools/community/${post.id}/replies`, {
        method: 'POST',
        body: { body: replyText },
      })
      setReplyText('')
      const data = await api(`/tools/community/${post.id}/replies`)
      setReplies(data.items)
      setItems((current) =>
        current.map((item) =>
          item.id === post.id ? { ...item, replies_count: (item.replies_count || 0) + 1 } : item,
        ),
      )
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function removePost(post) {
    try {
      await api(`/tools/community/${post.id}`, { method: 'DELETE' })
      toast.success('Post deleted')
      await load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  if (loading) return <PageLoader label="Loading the community…" />

  return (
    <div className="tool-page">
      <div className="page-head">
        <div>
          <h1>Creator community</h1>
          <p>Ask a question, share what worked, and learn from other creators.</p>
        </div>
        <Badge tone="good" dot>
          {items.length} discussion{items.length === 1 ? '' : 's'}
        </Badge>
      </div>

      <div className="tool-split">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Sparkles size={13} /> Ask something
              </span>
              <h2>Start a thread</h2>
            </div>
          </div>

          <input
            type="text"
            placeholder="Title — what do you want to know?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            rows={5}
            placeholder="Add the details: what you tried, where you are stuck…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <input
            type="text"
            placeholder="Tags, comma separated (optional)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />

          <div className="form-actions">
            <button className="btn" onClick={createPost} disabled={busy === 'create'}>
              {busy === 'create' ? <Spinner /> : <Send size={17} />} Post question
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <MessageCircle size={13} /> Discussions
              </span>
              <h2>Latest questions</h2>
            </div>
          </div>

          {!items.length ? (
            <EmptyState
              icon={MessageCircle}
              title="No discussions yet"
              text="Be the first to ask the community something."
            />
          ) : (
            <div className="thread-list">
              {items.map((post) => (
                <article key={post.id} className="thread">
                  <header>
                    <Avatar name={post.author?.name} size={34} />
                    <div>
                      <b>{post.author?.name}</b>
                      <span>{relativeTime(post.created)}</span>
                    </div>
                    {post.author?.id === user?.id && (
                      <button className="icon-btn" title="Delete" onClick={() => removePost(post)}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </header>
                  <h3>{post.title}</h3>
                  <p>{post.body}</p>
                  {post.tags?.length > 0 && (
                    <div className="tag-cloud">
                      {post.tags.map((tag) => (
                        <span key={tag} className="tag-chip">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <footer>
                    <button className={`like-btn ${post.likedByMe ? 'on' : ''}`} onClick={() => toggleLike(post)}>
                      <Heart size={15} fill={post.likedByMe ? 'currentColor' : 'none'} /> {post.likes_count}
                    </button>
                    <button className="like-btn" onClick={() => openReplies(post)}>
                      <MessageCircle size={15} /> {post.replies_count} replies
                    </button>
                  </footer>

                  {openThread === post.id && (
                    <div className="thread-replies">
                      {replies.map((reply) => (
                        <div key={reply.id} className="reply">
                          <Avatar name={reply.author?.name} size={26} />
                          <div>
                            <b>{reply.author?.name}</b>
                            <span>{reply.body}</span>
                          </div>
                        </div>
                      ))}
                      <div className="reply-box">
                        <input
                          type="text"
                          placeholder="Write a helpful reply…"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && addReply(post)}
                        />
                        <button className="btn small" onClick={() => addReply(post)} disabled={busy === 'reply'}>
                          {busy === 'reply' ? <Spinner /> : <Send size={15} />}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
