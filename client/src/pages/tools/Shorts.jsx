import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Clapperboard, Download, Scissors, Sparkles, Trash2, UploadCloud, Youtube } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { pb } from '../../lib/pb'
import { useAuth } from '../../context/AuthContext'
import { Badge, Field, PageLoader, Spinner } from '../../components/UI'
import { prettyBytes } from '../../lib/format'

const ASPECTS = [
  { value: '9:16', label: '9:16 vertical', hint: 'Shorts / Reels' },
  { value: '1:1', label: '1:1 square', hint: 'Feed post' },
  { value: '16:9', label: '16:9 wide', hint: 'Standard video' },
]

function timecode(seconds) {
  const s = Math.max(0, Number(seconds) || 0)
  const m = Math.floor(s / 60)
  const rest = Math.floor(s % 60)
  return `${m}:${String(rest).padStart(2, '0')}`
}

export default function ShortsTool() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const inputRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [job, setJob] = useState(null)
  const [duration, setDuration] = useState(0)
  const [clips, setClips] = useState([])
  const [aspect, setAspect] = useState('9:16')
  const [source, setSource] = useState(null)

  useEffect(() => {
    api('/config')
      .then(() => setLoading(false))
      .catch(() => setLoading(false))
  }, [])

  const totalLength = useMemo(
    () => clips.reduce((sum, clip) => sum + Math.max(0, clip.end - clip.start), 0),
    [clips],
  )

  async function upload(file) {
    if (!file) return
    setBusy('upload')
    setJob(null)
    setClips([])
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('aspect', aspect)
      const data = await api('/tools/shorts/upload', { method: 'POST', body: form })
      setJob(data.job)
      setDuration(data.duration)
      setClips((data.suggested || []).map((clip) => ({ ...clip, caption: '' })))
      setSource({ name: file.name, size: file.size })
      toast.success(`Video loaded — ${timecode(data.duration)} long`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  function autoSplit(count) {
    const usable = Math.min(duration, count * 45)
    const size = usable / count
    setClips(
      Array.from({ length: count }, (_, i) => ({
        start: Number((i * size).toFixed(2)),
        end: Number(Math.min(duration, (i + 1) * size).toFixed(2)),
        caption: '',
      })),
    )
  }

  function updateClip(index, patch) {
    setClips((current) => current.map((clip, i) => (i === index ? { ...clip, ...patch } : clip)))
  }

  async function render() {
    if (!job) return
    setBusy('render')
    try {
      const data = await api(`/tools/shorts/${job.id}/render`, {
        method: 'POST',
        body: { aspect, clips },
      })
      setJob(data.job)
      toast.success(`${data.job.outputs?.length || 0} clip${data.job.outputs?.length === 1 ? '' : 's'} ready`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function useInPost(filename) {
    if (!job) return
    setBusy(`post-${filename}`)
    try {
      const res = await fetch(`/api/tools/jobs/${job.id}/files/${encodeURIComponent(filename)}`, {
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      })
      if (!res.ok) throw new Error('Could not read the rendered clip')
      const blob = await res.blob()

      const form = new FormData()
      form.append('user', user.id)
      form.append('title', job.title || 'Short clip')
      form.append('content', clips.map((c) => c.caption).filter(Boolean).join('\n'))
      form.append('status', 'draft')
      form.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
      form.append('share_token', crypto.randomUUID().replace(/-/g, '').slice(0, 24))
      form.append('media', blob, filename)

      const post = await pb.collection('posts').create(form)
      toast.success('Draft created with the clip')
      navigate(`/app/compose?draft=${post.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  function download(filename) {
    const url = `/api/tools/jobs/${job.id}/files/${encodeURIComponent(filename)}`
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
  }

  if (loading) return <PageLoader label="Loading shorts maker…" />

  return (
    <div className="tool-page">
      <div className="page-head">
        <div>
          <h1>Shorts maker</h1>
          <p>Cut one long video into vertical clips with the caption burned in — then post them anywhere.</p>
        </div>
        <Badge tone="good" dot>
          ffmpeg powered
        </Badge>
      </div>

      {!job ? (
        <div
          className="drop-zone"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            upload(e.dataTransfer.files?.[0])
          }}
        >
          <span className="drop-ico">
            {busy === 'upload' ? <Spinner size={26} /> : <UploadCloud size={26} />}
          </span>
          <h3>{busy === 'upload' ? 'Uploading…' : 'Drop a video here'}</h3>
          <p>MP4, MOV, WEBM or MKV. The longer the source, the more clips you can make.</p>
          <button className="btn" disabled={busy === 'upload'}>
            <Scissors size={17} /> Choose video
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </div>
      ) : (
        <>
          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Clapperboard size={13} /> Source
                </span>
                <h2>{source?.name}</h2>
              </div>
              <Badge tone="muted">
                {timecode(duration)} · {prettyBytes(source?.size || 0)}
              </Badge>
            </div>

            <div className="field-row">
              <Field label="Format">
                <div className="seg">
                  {ASPECTS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={aspect === item.value ? 'on' : ''}
                      onClick={() => setAspect(item.value)}
                      title={item.hint}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Auto split">
                <div className="seg">
                  {[1, 3, 5].map((count) => (
                    <button key={count} type="button" onClick={() => autoSplit(count)}>
                      {count} clip{count > 1 ? 's' : ''}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="card-kicker">
                  <Scissors size={13} /> Clips
                </span>
                <h2>Trim and caption</h2>
              </div>
              <Badge tone="muted">total {timecode(totalLength)}</Badge>
            </div>

            <div className="clip-list">
              {clips.map((clip, index) => (
                <div key={index} className="clip-row">
                  <span className="clip-index">{index + 1}</span>
                  <div className="clip-fields">
                    <div className="clip-times">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={clip.start}
                        onChange={(e) => updateClip(index, { start: Number(e.target.value) })}
                      />
                      <span>→</span>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={clip.end}
                        onChange={(e) => updateClip(index, { end: Number(e.target.value) })}
                      />
                    </div>
                    <input
                      className="clip-caption"
                      placeholder="Caption burned into the video (optional)"
                      value={clip.caption}
                      onChange={(e) => updateClip(index, { caption: e.target.value })}
                    />
                  </div>
                  <button
                    className="icon-btn"
                    title="Remove clip"
                    onClick={() => setClips((c) => c.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {!clips.length && <p className="muted">Add a clip to get started.</p>}
            </div>

            <div className="form-actions">
              <button className="btn ghost" onClick={() => autoSplit(3)}>
                <Sparkles size={16} /> Auto split
              </button>
              <button className="btn" onClick={render} disabled={busy === 'render' || !clips.length}>
                {busy === 'render' ? <Spinner /> : <Scissors size={17} />} Render clips
              </button>
            </div>
          </section>

          {job.outputs?.length > 0 && (
            <section className="card">
              <div className="card-head">
                <div>
                  <span className="card-kicker">
                    <Youtube size={13} /> Output
                  </span>
                  <h2>Ready to post</h2>
                </div>
              </div>
              <div className="output-grid">
                {job.outputs.map((file) => (
                  <div key={file} className="output-card">
                    <video
                      controls
                      preload="metadata"
                      src={`/api/tools/jobs/${job.id}/files/${encodeURIComponent(file)}`}
                    />
                    <div className="output-actions">
                      <button className="btn small" onClick={() => useInPost(file)} disabled={busy === `post-${file}`}>
                        {busy === `post-${file}` ? <Spinner /> : <ArrowRight size={15} />} Use in post
                      </button>
                      <button className="icon-btn" title="Download" onClick={() => download(file)}>
                        <Download size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
