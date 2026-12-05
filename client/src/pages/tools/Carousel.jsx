import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, Images, Send, Sparkles, Trash2, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { pb } from '../../lib/pb'
import { Badge, Field, PageLoader, Spinner } from '../../components/UI'

export default function CarouselTool() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const inputRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [accounts, setAccounts] = useState([])
  const [slides, setSlides] = useState([])
  const [caption, setCaption] = useState('')
  const [instagram, setInstagram] = useState(false)

  useEffect(() => {
    Promise.all([api('/accounts'), api('/config')])
      .then(([acc]) => {
        setAccounts(acc.items)
        setInstagram(acc.items.some((a) => a.platform === 'instagram' && !a.demo))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const images = useMemo(() => slides.filter((s) => s.kind === 'image'), [slides])

  function addFiles(files) {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'))
    if (!list.length) {
      toast.error('Pick image files only.')
      return
    }
    const next = list.map((file) => ({
      id: crypto.randomUUID(),
      file,
      kind: 'image',
      name: file.name,
      url: URL.createObjectURL(file),
      text: '',
    }))
    setSlides((current) => [...current, ...next].slice(0, 10))
  }

  function move(index, direction) {
    setSlides((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const copy = [...current]
      ;[copy[index], copy[target]] = [copy[target], copy[index]]
      return copy
    })
  }

  function remove(index) {
    setSlides((current) => {
      const item = current[index]
      if (item?.url) URL.revokeObjectURL(item.url)
      return current.filter((_, i) => i !== index)
    })
  }

  function updateText(index, value) {
    setSlides((current) => current.map((s, i) => (i === index ? { ...s, text: value } : s)))
  }

  async function build({ publish }) {
    if (!images.length) {
      toast.error('Add at least one image.')
      return
    }
    setBusy(publish ? 'publish' : 'draft')
    try {
      const form = new FormData()
      form.append('user', user.id)
      form.append('title', caption.slice(0, 80) || 'Carousel post')
      form.append('content', caption)
      form.append('status', 'draft')
      form.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
      form.append('share_token', crypto.randomUUID().replace(/-/g, '').slice(0, 24))
      for (const slide of images) form.append('media', slide.file, slide.name)

      const post = await pb.collection('posts').create(form)
      toast.success(`Carousel saved with ${images.length} slides`)

      if (publish) {
        if (!instagram) {
          toast.error('Connect an Instagram account first.')
          navigate('/app/accounts')
          return
        }
        await api(`/posts/${post.id}/submit`, {
          method: 'POST',
          body: { platforms: ['instagram'], content: caption, title: post.title },
        })
        toast.success('Publishing the carousel to Instagram…')
        navigate('/app/posts')
        return
      }
      navigate(`/app/compose?draft=${post.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  if (loading) return <PageLoader label="Loading carousel maker…" />

  return (
    <div className="tool-page">
      <div className="page-head">
        <div>
          <h1>Carousel maker</h1>
          <p>Arrange images into a swipeable post and send it straight to Instagram.</p>
        </div>
        <Badge tone={instagram ? 'good' : 'muted'} dot>
          {instagram ? 'Instagram connected' : 'Instagram not connected'}
        </Badge>
      </div>

      <div className="tool-split">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Images size={13} /> Slides
              </span>
              <h2>Up to 10 images</h2>
            </div>
            <Badge tone="muted">{images.length}/10</Badge>
          </div>

          <div
            className="drop-zone slim"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              addFiles(e.dataTransfer.files)
            }}
          >
            <span className="drop-ico">
              <UploadCloud size={22} />
            </span>
            <p>Drop images here or click to choose</p>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </div>

          <div className="slide-list">
            {slides.map((slide, index) => (
              <div key={slide.id} className="slide-row">
                <span className="slide-index">{index + 1}</span>
                <img src={slide.url} alt="" />
                <input
                  placeholder="Slide text (optional)"
                  value={slide.text}
                  onChange={(e) => updateText(index, e.target.value)}
                />
                <div className="slide-actions">
                  <button className="icon-btn" title="Move up" onClick={() => move(index, -1)}>
                    <ArrowUp size={15} />
                  </button>
                  <button className="icon-btn" title="Move down" onClick={() => move(index, 1)}>
                    <ArrowDown size={15} />
                  </button>
                  <button className="icon-btn" title="Remove" onClick={() => remove(index)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
            {!slides.length && <p className="muted">No slides yet.</p>}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Sparkles size={13} /> Caption
              </span>
              <h2>Tell the story</h2>
            </div>
          </div>

          <Field label="Post caption" hint={`${caption.length}/2200`}>
            <textarea
              rows={8}
              maxLength={2200}
              placeholder="Write the caption that goes with the swipe…"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </Field>

          <div className="form-actions">
            <button className="btn ghost" onClick={() => build({ publish: false })} disabled={busy !== ''}>
              {busy === 'draft' ? <Spinner /> : null} Save as draft
            </button>
            <button className="btn" onClick={() => build({ publish: true })} disabled={busy !== ''}>
              {busy === 'publish' ? <Spinner /> : <Send size={17} />} Publish to Instagram
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
