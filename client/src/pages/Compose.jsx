import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  Check,
  ChevronDown,
  Clock3,
  Globe,
  Image as ImageIcon,
  Instagram,
  Link2,
  Loader2,
  Lock,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  Video,
  Wand2,
  X,
  Youtube,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { pb } from '../lib/pb'
import { api, mediaUrl } from '../lib/api'
import {
  defaultScheduleValue,
  fileKind,
  formatDate,
  formatTime,
  prettyBytes,
  toLocalInputValue,
} from '../lib/format'
import { PlatformIcon } from '../components/Brand'
import { Badge, Field, Spinner } from '../components/UI'

const PLATFORM_ORDER = ['youtube', 'instagram', 'facebook', 'x', 'telegram']
const LIMITS = { instagram: 2200, youtube: 5000, facebook: 63206, x: 280, telegram: 4096 }

function emptyForm() {
  return {
    title: '',
    content: '',
    mode: 'schedule',
    scheduledAt: defaultScheduleValue(),
    visibility: 'public',
  }
}

export default function Compose() {
  const { user, fileToken } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const draftId = params.get('draft')
  const prefill = params.get('text') || ''

  const [accounts, setAccounts] = useState([])
  const [config, setConfig] = useState(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(() => ({ ...emptyForm(), content: prefill }))
  const [platforms, setPlatforms] = useState([])
  const [media, setMedia] = useState([])
  const [preview, setPreview] = useState('instagram')
  const [busy, setBusy] = useState('')
  const [drag, setDrag] = useState(false)
  const [editing, setEditing] = useState(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const fileInput = useRef(null)

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [acc, cfg] = await Promise.all([api('/accounts'), api('/config')])
        if (!alive) return
        setAccounts(acc.items)
        setConfig(cfg)
        const unique = Array.from(new Set(acc.items.map((a) => a.platform))).filter((p) =>
          PLATFORM_ORDER.includes(p),
        )
        setPlatforms(unique)
        if (unique[0]) setPreview(unique[0])
      } catch (err) {
        toast.error(err.message)
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!draftId) return
    let alive = true
    async function loadDraft() {
      try {
        const post = await pb.collection('posts').getOne(draftId)
        if (!alive) return
        if (post.user !== user.id) throw new Error('Draft not found')
        setEditing(post)
        setForm((f) => ({
          ...f,
          title: post.title || '',
          content: post.content || '',
          mode: post.scheduled_at ? 'schedule' : 'now',
          scheduledAt: post.scheduled_at ? toLocalInputValue(post.scheduled_at) : defaultScheduleValue(),
          visibility: post.visibility || 'public',
        }))
        setMedia(
          (post.media || []).map((name) => ({
            existing: true,
            name,
            url: mediaUrl(post, name, fileToken),
            kind: fileKind(name),
            size: 0,
          })),
        )
        if (post.targets?.length) setPlatforms(post.targets.map((t) => t.platform))
      } catch (err) {
        toast.error(err.message)
      }
    }
    loadDraft()
    return () => {
      alive = false
    }
  }, [draftId, user.id, fileToken])

  const connectedPlatforms = useMemo(
    () => Array.from(new Set(accounts.map((a) => a.platform))).filter((p) => PLATFORM_ORDER.includes(p)),
    [accounts],
  )

  function togglePlatform(platform) {
    setPlatforms((current) =>
      current.includes(platform) ? current.filter((p) => p !== platform) : [...current, platform],
    )
    setPreview(platform)
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || [])
    if (!incoming.length) return
    const allowed = incoming.filter((f) => /^(image|video)\//.test(f.type))
    if (allowed.length !== incoming.length) toast.error('Only images and videos can be attached.')
    const next = allowed.map((file) => ({
      file,
      name: file.name,
      size: file.size,
      kind: file.type.startsWith('video') ? 'video' : 'image',
      url: URL.createObjectURL(file),
    }))
    setMedia((current) => [...current, ...next].slice(0, 10))
  }

  function removeMedia(index) {
    setMedia((current) => {
      const item = current[index]
      if (item?.url && !item.existing) URL.revokeObjectURL(item.url)
      return current.filter((_, i) => i !== index)
    })
  }

  function autoPickPlatforms() {
    const kinds = new Set(media.map((m) => m.kind))
    const picks = []
    if (kinds.has('video') && connectedPlatforms.includes('youtube')) picks.push('youtube')
    if ((kinds.has('image') || kinds.has('video')) && connectedPlatforms.includes('instagram')) picks.push('instagram')
    if (picks.length) {
      setPlatforms(picks)
      setPreview(picks[0])
      toast.success(`Selected ${picks.length} matching platform${picks.length > 1 ? 's' : ''}`)
    }
  }

  async function saveDraft() {
    if (!form.content.trim() && !form.title.trim() && !media.length) {
      toast.error('Write something first.')
      return
    }
    setBusy('draft')
    try {
      const post = await persistPost('draft')
      toast.success('Draft saved')
      navigate(`/app/compose?draft=${post.id}`, { replace: true })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function persistPost(status = 'draft') {
    const fd = new FormData()
    fd.append('user', user.id)
    fd.append('title', form.title)
    fd.append('content', form.content)
    fd.append('status', status)
    fd.append('timezone', timezone)
    fd.append('visibility', form.visibility || 'public')
    if (!editing) fd.append('share_token', crypto.randomUUID().replace(/-/g, '').slice(0, 24))

    const kept = media.filter((m) => m.existing)
    const fresh = media.filter((m) => m.file)
    if (editing) {
      if (kept.length === 0 && fresh.length === 0) fd.append('media', '')
      for (const item of kept) fd.append('media', item.name)
    }
    for (const item of fresh) fd.append('media', item.file)

    if (editing) {
      return pb.collection('posts').update(editing.id, fd)
    }
    return pb.collection('posts').create(fd)
  }

  async function submit() {
    if (!platforms.length) {
      toast.error('Choose at least one platform.')
      return
    }
    if (!form.content.trim() && !media.length) {
      toast.error('Write a caption or add media.')
      return
    }
    if (form.mode === 'schedule' && !form.scheduledAt) {
      toast.error('Pick a date and time.')
      return
    }

    const hasVideo = media.some((m) => m.kind === 'video')
    const hasImage = media.some((m) => m.kind === 'image')
    if (platforms.includes('youtube') && !hasVideo) {
      toast.error('YouTube needs a video attached.')
      return
    }
    if (platforms.includes('instagram') && !hasVideo && !hasImage) {
      toast.error('Instagram needs an image or video attached.')
      return
    }

    setBusy('publish')
    try {
      const post = await persistPost('draft')
      const scheduledAt =
        form.mode === 'schedule' && form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null
      await api(`/posts/${post.id}/submit`, {
        method: 'POST',
        body: {
          platforms,
          content: form.content,
          title: form.title,
          timezone,
          scheduledAt,
          visibility: form.visibility || 'public',
        },
      })
      toast.success(
        form.mode === 'schedule'
          ? `Scheduled for ${formatDate(form.scheduledAt)} at ${formatTime(form.scheduledAt)}`
          : 'Publishing started — watch it on the posts page.',
      )
      navigate('/app/posts')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function connectDemo() {
    try {
      await api('/accounts/demo', { method: 'POST' })
      const acc = await api('/accounts')
      setAccounts(acc.items)
      const unique = Array.from(new Set(acc.items.map((a) => a.platform)))
      setPlatforms(unique)
      toast.success('Demo accounts connected')
    } catch (err) {
      toast.error(err.message)
    }
  }

  const charLimit = LIMITS[preview] || 2200
  const firstMedia = media[0]
  const demoSelected =
    config?.demoMode && platforms.some((p) => !config?.platforms?.[p]?.configured)

  if (loading) {
    return (
      <div className="compose-loading">
        <Spinner size={26} /> Loading composer…
      </div>
    )
  }

  return (
    <div className="compose">
      <div className="compose-head">
        <div>
          <h1>{editing ? 'Edit post' : 'Create a post'}</h1>
          <p>Write once. We adapt it for each platform you pick.</p>
        </div>
        <div className="compose-head-actions">
          <button className="btn ghost" onClick={saveDraft} disabled={Boolean(busy)}>
            {busy === 'draft' ? <Spinner /> : null} Save draft
          </button>
          <button className="btn" onClick={submit} disabled={Boolean(busy) || !platforms.length}>
            {busy === 'publish' ? <Spinner /> : form.mode === 'schedule' ? <CalendarClock size={17} /> : <Send size={17} />}
            {form.mode === 'schedule' ? 'Schedule post' : 'Publish now'}
          </button>
        </div>
      </div>

      {!accounts.length && (
        <div className="notice y">
          <span className="notice-ico">
            <Sparkles size={18} />
          </span>
          <div>
            <b>No accounts connected yet</b>
            <p>
              {config?.demoMode
                ? 'Add demo accounts to try the composer, or connect a real channel first.'
                : 'Connect a real YouTube or Instagram channel to start publishing.'}
            </p>
          </div>
          <div className="notice-actions">
            {config?.demoMode && (
              <button className="btn ghost small" onClick={connectDemo}>
                <Wand2 size={15} /> Use demo accounts
              </button>
            )}
            <Link to="/app/accounts" className="btn small">
              Connect real account
            </Link>
          </div>
        </div>
      )}

      <div className="compose-grid">
        <div className="compose-main">
          <section className="card compose-card">
            <div className="card-head">
              <div>
                <span className="card-kicker">01 · Content</span>
                <h2>Caption & title</h2>
              </div>
              <span className="char-count">
                {form.content.length}/{charLimit}
              </span>
            </div>

            <Field label="Title" hint="Used by YouTube">
              <input
                value={form.title}
                maxLength={200}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Give your post a title"
              />
            </Field>

            <Field label="Caption">
              <div className="composer-area">
                <textarea
                  rows={6}
                  value={form.content}
                  maxLength={form.content.length > charLimit ? 20000 : 20000}
                  onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                  placeholder="Write your caption, add emojis and hashtags…"
                />
                <div className="composer-tools">
                  <div className="emoji-row">
                    {['🔥', '🎬', '✨', '👉', '❤️', '🙌'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, content: f.content + emoji }))}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <span className="composer-hint">
                    {form.content.length > charLimit && (
                      <Badge tone="warn">Too long for {preview}</Badge>
                    )}
                  </span>
                </div>
              </div>
            </Field>

            <div className="field">
              <span className="field-label">
                Media <em>images or video · up to 10 files</em>
              </span>
              <div
                className={`dropzone ${drag ? 'over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrag(false)
                  addFiles(e.dataTransfer.files)
                }}
                onClick={() => fileInput.current?.click()}
              >
                <span className="dropzone-ico">
                  <UploadCloud size={24} />
                </span>
                <div>
                  <b>Drop files here or click to upload</b>
                  <span>JPG, PNG, MP4, MOV, WEBM · 250 MB each</span>
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  hidden
                  onChange={(e) => {
                    addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </div>

              {media.length > 0 && (
                <>
                  <div className="media-grid">
                    {media.map((item, index) => (
                      <div key={`${item.name}-${index}`} className={`media-item ${item.kind}`}>
                        {item.kind === 'image' ? (
                          <img src={item.url} alt={item.name} />
                        ) : (
                          <video src={item.url} muted playsInline preload="metadata" />
                        )}
                        <span className="media-kind">
                          {item.kind === 'video' ? <Video size={13} /> : <ImageIcon size={13} />}
                          {item.kind}
                        </span>
                        {item.size > 0 && <span className="media-size">{prettyBytes(item.size)}</span>}
                        <button
                          type="button"
                          className="media-remove"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeMedia(index)
                          }}
                          aria-label="Remove"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    {media.length < 10 && (
                      <button type="button" className="media-add" onClick={() => fileInput.current?.click()}>
                        <Plus size={22} />
                        <span>Add more</span>
                      </button>
                    )}
                  </div>
                  {media.length && connectedPlatforms.length > 0 && (
                    <button type="button" className="auto-pick" onClick={autoPickPlatforms}>
                      <Wand2 size={14} /> Auto-pick matching platforms
                    </button>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">02 · Destinations</span>
                <h2>Where should it go?</h2>
              </div>
              <Link to="/app/accounts" className="text-link">
                Manage accounts
              </Link>
            </div>
            <div className="platform-picker">
              {PLATFORM_ORDER.map((platform) => {
                const connected = connectedPlatforms.includes(platform)
                const active = platforms.includes(platform)
                const meta = config?.platforms?.[platform]
                return (
                  <button
                    key={platform}
                    type="button"
                    className={`pf-pick ${active ? 'on' : ''} ${!connected ? 'off' : ''}`}
                    onClick={() => connected && togglePlatform(platform)}
                    title={connected ? `Toggle ${meta?.label || platform}` : 'Connect this account first'}
                  >
                    <PlatformIcon platform={platform} size={38} />
                    <span>
                      <b>{meta?.label || platform}</b>
                      <small>
                        {connected
                          ? meta?.configured
                            ? 'Live API'
                            : 'Demo / API not set'
                          : 'Not connected'}
                      </small>
                    </span>
                    <span className="pf-pick-check">{active ? <Check size={14} strokeWidth={3} /> : <Plus size={14} />}</span>
                  </button>
                )
              })}
            </div>
            {demoSelected && (
              <div className="inline-note">
                <Sparkles size={14} /> Some selected destinations don&apos;t have API keys yet, so their
                publish will be simulated. Add keys in <code>.env</code> for real uploads.
              </div>
            )}
            {platforms.includes('youtube') && (
              <Field label="YouTube visibility">
                <div className="seg">
                  {[
                    { value: 'public', label: 'Public', Icon: Globe },
                    { value: 'unlisted', label: 'Unlisted', Icon: Link2 },
                    { value: 'private', label: 'Private', Icon: Lock },
                  ].map(({ value, label, Icon }) => (
                    <button
                      key={value}
                      type="button"
                      className={form.visibility === value ? 'on' : ''}
                      onClick={() => setForm((f) => ({ ...f, visibility: value }))}
                    >
                      <Icon size={15} /> {label}
                    </button>
                  ))}
                </div>
              </Field>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">03 · Timing</span>
                <h2>When?</h2>
              </div>
            </div>
            <div className="seg">
              <button
                type="button"
                className={form.mode === 'now' ? 'on' : ''}
                onClick={() => setForm((f) => ({ ...f, mode: 'now' }))}
              >
                <Send size={16} /> Publish now
              </button>
              <button
                type="button"
                className={form.mode === 'schedule' ? 'on' : ''}
                onClick={() => setForm((f) => ({ ...f, mode: 'schedule' }))}
              >
                <CalendarClock size={16} /> Schedule
              </button>
            </div>
            {form.mode === 'schedule' ? (
              <div className="schedule-row">
                <Field label="Date & time">
                  <input
                    type="datetime-local"
                    value={form.scheduledAt}
                    min={toLocalInputValue(Date.now())}
                    onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                  />
                </Field>
                <div className="schedule-quick">
                  <span>Quick pick</span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(Date.now() + 60 * 60 * 1000)
                      d.setMinutes(0, 0, 0)
                      setForm((f) => ({ ...f, scheduledAt: toLocalInputValue(d) }))
                    }}
                  >
                    In 1 hour
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date()
                      d.setDate(d.getDate() + 1)
                      d.setHours(9, 0, 0, 0)
                      setForm((f) => ({ ...f, scheduledAt: toLocalInputValue(d) }))
                    }}
                  >
                    Tomorrow 9 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date()
                      d.setDate(d.getDate() + (8 - d.getDay()) % 7 || 7)
                      d.setHours(18, 0, 0, 0)
                      setForm((f) => ({ ...f, scheduledAt: toLocalInputValue(d) }))
                    }}
                  >
                    Next Sunday
                  </button>
                </div>
              </div>
            ) : (
              <div className="inline-note blue">
                <Clock3 size={14} /> This will start publishing as soon as you press the button.
              </div>
            )}
            <div className="tz-line">
              Times use your local time zone: <b>{timezone}</b>
            </div>
          </section>
        </div>

        <aside className="compose-side">
          <div className="preview-wrap">
            <div className="preview-head">
              <span>Live preview</span>
              <div className="preview-tabs">
                {platforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={preview === p ? 'on' : ''}
                    onClick={() => setPreview(p)}
                    title={p}
                  >
                    <PlatformIcon platform={p} size={22} />
                  </button>
                ))}
              </div>
            </div>

            {preview === 'youtube' ? (
              <div className="yt-preview">
                <div className="yt-screen">
                  {firstMedia?.kind === 'video' ? (
                    <video src={firstMedia.url} muted playsInline />
                  ) : firstMedia?.kind === 'image' ? (
                    <img src={firstMedia.url} alt="" />
                  ) : (
                    <span className="yt-empty">
                      <Play size={24} fill="currentColor" /> Your video
                    </span>
                  )}
                  <span className="yt-play">
                    <Play size={18} fill="currentColor" />
                  </span>
                </div>
                <div className="yt-meta">
                  <span className="yt-avatar">{user?.name?.[0]?.toUpperCase() || 'P'}</span>
                  <div>
                    <b>{form.title || 'Your video title'}</b>
                    <span>{user?.name || 'Your channel'} · Just now</span>
                  </div>
                  <MoreDots />
                </div>
              </div>
            ) : preview === 'instagram' ? (
              <div className="ig-preview">
                <div className="ig-top">
                  <span className="ig-avatar">{user?.name?.[0]?.toUpperCase() || 'P'}</span>
                  <div>
                    <b>{(user?.name || 'yourhandle').toLowerCase().replace(/\s+/g, '')}</b>
                    <span>Original audio</span>
                  </div>
                  <MoreDots />
                </div>
                <div className="ig-media">
                  {firstMedia?.kind === 'image' ? (
                    <img src={firstMedia.url} alt="" />
                  ) : firstMedia?.kind === 'video' ? (
                    <video src={firstMedia.url} muted playsInline controls />
                  ) : (
                    <span className="ig-empty">
                      <ImageIcon size={28} />
                      <small>Your image or reel appears here</small>
                    </span>
                  )}
                </div>
                <div className="ig-actions">
                  <span>♥</span>
                  <span>💬</span>
                  <span>✈</span>
                  <span className="ig-save">⌑</span>
                </div>
                <p className="ig-caption">
                  <b>{(user?.name || 'yourhandle').toLowerCase().replace(/\s+/g, '')}</b>{' '}
                  {form.content || 'Your caption will show up here.'}
                </p>
                <span className="ig-time">Just now</span>
              </div>
            ) : (
              <div className="generic-preview">
                <div className="generic-top">
                  <PlatformIcon platform={preview} size={36} />
                  <div>
                    <b>{config?.platforms?.[preview]?.label || preview}</b>
                    <span>Preview</span>
                  </div>
                </div>
                <p>{form.content || 'Your caption will show up here.'}</p>
                {firstMedia && (
                  <div className="generic-media">
                    {firstMedia.kind === 'image' ? <img src={firstMedia.url} alt="" /> : <video src={firstMedia.url} muted />}
                  </div>
                )}
              </div>
            )}

            <div className="preview-note">
              <Clock3 size={14} />
              {form.mode === 'schedule'
                ? `Goes out ${formatDate(form.scheduledAt)} at ${formatTime(form.scheduledAt)}`
                : 'Publishes immediately'}
            </div>
          </div>

          <section className="card side-summary">
            <h3>Post summary</h3>
            <div className="summary-row">
              <span>Platforms</span>
              <b>{platforms.length || 'None'}</b>
            </div>
            <div className="summary-row">
              <span>Media</span>
              <b>{media.length || 'None'}</b>
            </div>
            <div className="summary-row">
              <span>Caption</span>
              <b>{form.content.length} chars</b>
            </div>
            <div className="summary-row">
              <span>Mode</span>
              <b>{form.mode === 'schedule' ? 'Scheduled' : 'Publish now'}</b>
            </div>
            <button className="btn wide" onClick={submit} disabled={Boolean(busy) || !platforms.length}>
              {busy === 'publish' ? <Spinner /> : form.mode === 'schedule' ? <CalendarClock size={17} /> : <Send size={17} />}
              {form.mode === 'schedule' ? 'Schedule post' : 'Publish now'}
            </button>
            <button className="btn ghost wide" onClick={saveDraft} disabled={Boolean(busy)}>
              Save as draft
            </button>
          </section>

          <section className="card side-help">
            <span className="side-tip-ico">
              <Youtube size={19} />
            </span>
            <h3>YouTube needs a video</h3>
            <p>Attach an MP4/MOV vertical video for Shorts or a normal landscape video for long-form.</p>
          </section>
        </aside>
      </div>
    </div>
  )
}

function MoreDots() {
  return <span className="more-dots">•••</span>
}
