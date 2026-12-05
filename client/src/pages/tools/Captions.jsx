import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Copy, MessageSquareQuote, Sparkles, Type } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { Badge, Field, PageLoader, Spinner } from '../../components/UI'

const PLATFORMS = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'x', label: 'X' },
  { value: 'telegram', label: 'Telegram' },
]

const TONES = [
  { value: 'energetic', label: 'Energetic' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'professional', label: 'Professional' },
  { value: 'bold', label: 'Bold' },
]

export default function CaptionsTool() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [topic, setTopic] = useState('')
  const [platform, setPlatform] = useState('youtube')
  const [tone, setTone] = useState('energetic')
  const [extra, setExtra] = useState('')
  const [result, setResult] = useState(null)
  const [provider, setProvider] = useState(null)

  useEffect(() => {
    api('/config')
      .then((cfg) => {
        setProvider(cfg.aiProvider || null)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function generate() {
    if (!topic.trim()) {
      toast.error('Tell the tool what the post is about.')
      return
    }
    setBusy(true)
    try {
      const data = await api('/tools/captions', {
        method: 'POST',
        body: { topic, platform, tone, extra },
      })
      setResult(data)
      setProvider(data.ai)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function copy(text, label = 'Copied') {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(label)
    } catch {
      toast.error('Could not copy to the clipboard')
    }
  }

  function toPost() {
    if (!result) return
    const text = [result.caption, '', result.hashtags.join(' ')].join('\n').trim()
    navigate(`/app/compose?text=${encodeURIComponent(text)}`)
  }

  if (loading) return <PageLoader label="Loading caption studio…" />

  return (
    <div className="tool-page">
      <div className="page-head">
        <div>
          <h1>AI captions</h1>
          <p>Turn a topic into hooks, a full caption and ready-to-use hashtags.</p>
        </div>
        {provider && (
          <Badge tone={provider.provider === 'local' ? 'muted' : 'good'} dot>
            {provider.label}
          </Badge>
        )}
      </div>

      <div className="tool-split">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Type size={13} /> Brief
              </span>
              <h2>What is the post about?</h2>
            </div>
          </div>

          <Field label="Topic or idea">
            <input
              type="text"
              placeholder="e.g. 3 ways to shoot better Reels with a phone"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </Field>

          <Field label="Extra context" hint="optional">
            <textarea
              rows={3}
              placeholder="Audience, product, offer, angle…"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          </Field>

          <div className="field-row">
            <Field label="Platform">
              <div className="seg wrap">
                {PLATFORMS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={platform === item.value ? 'on' : ''}
                    onClick={() => setPlatform(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <Field label="Tone">
            <div className="seg wrap">
              {TONES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={tone === item.value ? 'on' : ''}
                  onClick={() => setTone(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </Field>

          <div className="form-actions">
            <button className="btn" onClick={generate} disabled={busy}>
              {busy ? <Spinner /> : <Sparkles size={17} />} Generate
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <MessageSquareQuote size={13} /> Output
              </span>
              <h2>Hooks, caption and tags</h2>
            </div>
            {result && (
              <button className="btn small" onClick={toPost}>
                <ArrowRight size={15} /> Open in composer
              </button>
            )}
          </div>

          {!result ? (
            <p className="muted">
              Write a topic on the left and press Generate. You get five hooks, a full caption and a tag
              set you can paste straight into a post.
            </p>
          ) : (
            <div className="stack">
              <div>
                <div className="row-between">
                  <b>Hooks</b>
                  <button className="text-link small" onClick={() => copy(result.hooks.join('\n'))}>
                    <Copy size={14} /> Copy all
                  </button>
                </div>
                <ul className="hook-list">
                  {result.hooks.map((hook) => (
                    <li key={hook}>
                      <span>{hook}</span>
                      <button className="icon-btn" title="Copy" onClick={() => copy(hook)}>
                        <Copy size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="row-between">
                  <b>Caption</b>
                  <button className="text-link small" onClick={() => copy(result.caption)}>
                    <Copy size={14} /> Copy
                  </button>
                </div>
                <pre className="caption-box">{result.caption}</pre>
              </div>

              <div>
                <div className="row-between">
                  <b>Hashtags</b>
                  <button className="text-link small" onClick={() => copy(result.hashtags.join(' '))}>
                    <Copy size={14} /> Copy
                  </button>
                </div>
                <div className="tag-cloud">
                  {result.hashtags.map((tag) => (
                    <button key={tag} className="tag-chip" onClick={() => copy(tag)}>
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="inline-note">
                <Check size={14} /> CTA: {result.cta}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
