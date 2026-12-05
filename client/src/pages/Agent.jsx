import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  ExternalLink,
  Flame,
  Languages,
  LayoutTemplate,
  Loader2,
  MonitorPlay,
  Music2,
  Radio,
  RefreshCw,
  Rocket,
  Settings2,
  Shuffle,
  Sparkles,
  Subtitles,
  TrendingUp,
  Type,
  Wand2,
  Youtube,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { pb } from '../lib/pb'
import { PlatformIcon } from '../components/Brand'
import { Badge, Field, PageLoader, Spinner } from '../components/UI'
import { formatNumber, relativeTime, truncate } from '../lib/format'
import { inr } from '../lib/plans'

const EXAMPLES = [
  'Chotu and the magic pencil adventure',
  'Babloo Bear scared of a cucumber',
  'Mimi Mouse and the talking parrot',
  'Tito Robot and the lost balloon',
  'Cute baby funny reaction when the phone rings',
]

const REGIONS = [
  ['IN', 'India'],
  ['US', 'United States'],
  ['GB', 'United Kingdom'],
  ['CA', 'Canada'],
  ['AU', 'Australia'],
  ['DE', 'Germany'],
  ['FR', 'France'],
  ['BR', 'Brazil'],
  ['ID', 'Indonesia'],
  ['JP', 'Japan'],
]

const PLATFORM_LABELS = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  facebook: 'Facebook',
  x: 'X (Twitter)',
  telegram: 'Telegram',
}

const FALLBACK_OPTIONS = {
  languages: [{ id: 'hinglish', label: 'Hinglish' }, { id: 'english', label: 'English' }, { id: 'hindi', label: 'Hindi' }],
  voices: [{ id: 'Kore', label: 'Kore', tone: 'Warm and clear' }, { id: 'Puck', label: 'Puck', tone: 'Upbeat and friendly' }],
  styles: [{ id: 'bold', label: 'Bold' }, { id: 'clean', label: 'Clean' }, { id: 'cinema', label: 'Cinema' }],
  music: [{ id: 'auto', label: 'Auto' }, { id: 'none', label: 'No music' }],
  transitions: [{ id: 'auto', label: 'Auto' }, { id: 'fade', label: 'Soft fade' }, { id: 'cut', label: 'Hard cut' }],
  captionStyles: [{ id: 'auto', label: 'Match template' }, { id: 'bold', label: 'Bold box' }, { id: 'minimal', label: 'Minimal' }, { id: 'boxed', label: 'Highlight' }, { id: 'none', label: 'No captions' }],
  aspects: [{ id: '9:16', label: '9:16 Shorts and Reels' }, { id: '1:1', label: '1:1 Feed square' }, { id: '16:9', label: '16:9 Widescreen' }],
  durations: [{ value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }],
  visualModes: [
    { id: 'trending', label: 'Trending topic', desc: 'Original AI-generated scene based on trending topic.' },
    { id: 'cartoon', label: 'AI cartoon', desc: 'AI drawn cartoon character scenes.' },
  ],
  characterPresets: [
    { id: 'cute-baby', label: 'Cute baby' },
    { id: 'funny-animal', label: 'Funny animal' },
    { id: 'cartoon-kid', label: 'Cartoon kid' },
    { id: 'chotu', label: 'Chotu' },
    { id: 'babloo-bear', label: 'Babloo Bear' },
    { id: 'mimi-mouse', label: 'Mimi Mouse' },
    { id: 'tito-robot', label: 'Tito Robot' },
    { id: 'mascot', label: 'Funny mascot' },
    { id: 'anime', label: 'Anime character' },
  ],
  motions: [
    { id: 'auto', label: 'Auto' },
    { id: 'zoom', label: 'Slow zoom' },
    { id: 'pan', label: 'Horizontal pan' },
    { id: 'none', label: 'Static frame' },
  ],
  platforms: Object.entries(PLATFORM_LABELS).map(([id, label]) => ({ id, label })),
}

const DEFAULT_FORM = {
  enabled: false,
  niche: '',
  region: 'IN',
  visibility: 'public',
  max_per_day: 1,
  language: 'hinglish',
  voice: 'Kore',
  style: 'bold',
  music: 'auto',
  transition: 'auto',
  caption_style: 'auto',
  aspect: '9:16',
  duration: 35,
  target_platforms: ['youtube'],
  topic_category: '',
  watermark: '',
  visual_mode: 'cartoon',
  video_engine: 'veo',
  max_animated_scenes: 4,
  character_preset: 'cute-baby',
  character_prompt: '',
  motion: 'auto',
  production_mode: false,
}

const STATUS = {
  queued: { label: 'Queued', tone: 'warn' },
  running: { label: 'Working', tone: 'blue' },
  preview: { label: 'Preview ready', tone: 'muted' },
  published: { label: 'Published', tone: 'good' },
  failed: { label: 'Failed', tone: 'bad' },
}

function formFromSettings(settings = {}) {
  return {
    enabled: Boolean(settings.enabled),
    niche: settings.niche || '',
    region: settings.region || 'IN',
    visibility: settings.visibility || 'public',
    max_per_day: settings.max_per_day ?? 1,
    language: settings.language || 'hinglish',
    voice: settings.voice || 'Kore',
    style: settings.style || 'bold',
    music: settings.music || 'auto',
    transition: settings.transition || 'auto',
    caption_style: settings.caption_style || settings.captionStyle || 'auto',
    aspect: settings.aspect || '9:16',
    duration: settings.duration || 35,
    target_platforms: Array.isArray(settings.target_platforms) && settings.target_platforms.length
      ? settings.target_platforms
      : ['youtube'],
    topic_category: settings.topic_category || '',
    watermark: settings.watermark || '',
    visual_mode: settings.visual_mode || 'cartoon',
    video_engine: settings.video_engine || 'veo',
    max_animated_scenes: Number(settings.max_animated_scenes || 4),
    character_preset: settings.character_preset || 'cute-baby',
    character_prompt: settings.character_prompt || '',
    motion: settings.motion || 'auto',
    production_mode: Boolean(settings.production_mode),
  }
}

function optionLabel(list, value) {
  return (list || []).find((item) => item.id === value)?.label || value
}

function RunPreview({ runId, filename, aspect = '9:16' }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    let objectUrl = ''
    fetch(`/api/agent/runs/${runId}/files/${encodeURIComponent(filename)}`, {
      headers: { Authorization: `Bearer ${pb.authStore.token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Could not load the preview video')
        return res.blob()
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        if (alive) setUrl(objectUrl)
      })
      .catch((err) => {
        if (alive) setError(err.message)
      })
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [runId, filename])

  if (error) return <p className="muted">{error}</p>
  if (!url) {
    return (
      <div className="agent-preview-loading">
        <Spinner size={18} /> Loading preview…
      </div>
    )
  }
  return (
    <video
      className="agent-preview"
      style={{ aspectRatio: String(aspect || '9:16').replace(':', ' / ') }}
      src={url}
      controls
      playsInline
      preload="metadata"
    />
  )
}

function RunCard({ run, onApprove }) {
  const [open, setOpen] = useState(false)
  const busy = run.status === 'queued' || run.status === 'running'
  const partial = run.status === 'published' && run.error
  const meta = partial ? { label: 'Published with warnings', tone: 'warn' } : STATUS[run.status] || STATUS.queued
  const log = run.log || []
  const results = (run.publish_results || []).filter((item) => item.remoteUrl)
  const creative = run.creative || {}

  return (
    <div className={`agent-run ${busy ? 'is-busy' : ''}`}>
      <div className="agent-run-head">
        <span className={`agent-run-dot ${run.status}`}>
          {busy ? <Loader2 className="spin" size={16} /> : run.status === 'published' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
        </span>
        <div className="agent-run-title">
          <b>{run.title || truncate(run.instruction, 80) || 'Untitled run'}</b>
          <span>
            {relativeTime(run.created)}
            {run.topic ? ` · ${truncate(run.topic, 70)}` : ''}
          </span>
        </div>
        <Badge tone={meta.tone} dot={!busy}>
          {meta.label}
        </Badge>
        <button className="btn small ghost" onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide' : 'Details'}
        </button>
      </div>

      {open && (
        <div className="agent-run-body">
          {run.error && (
            <p className="agent-error">
              <AlertCircle size={15} /> {run.error}
            </p>
          )}

          <div className="agent-run-chips">
            {creative.language && <span className="tag-chip"><Languages size={12} /> {optionLabel(FALLBACK_OPTIONS.languages, creative.language)}</span>}
            {creative.voice && <span className="tag-chip"><Music2 size={12} /> {creative.voice}</span>}
            {creative.style && <span className="tag-chip"><LayoutTemplate size={12} /> {creative.style}</span>}
            {creative.aspect && <span className="tag-chip"><MonitorPlay size={12} /> {creative.aspect}</span>}
            {(run.platforms || []).map((platform) => (
              <span className="tag-chip" key={platform}><PlatformIcon platform={platform} size={14} /> {PLATFORM_LABELS[platform] || platform}</span>
            ))}
          </div>

          {run.video && <RunPreview runId={run.id} filename={run.video} aspect={creative.aspect} />}

          {results.length > 0 ? (
            <div className="agent-publish-links">
              {results.map((item) => (
                <a
                  className="btn small"
                  href={item.remoteUrl}
                  key={`${item.platform}-${item.remoteId || item.remoteUrl}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.platform === 'youtube' ? <Youtube size={15} /> : <ExternalLink size={14} />}
                  {PLATFORM_LABELS[item.platform] || item.platform} <ExternalLink size={12} />
                </a>
              ))}
            </div>
          ) : run.remote_url ? (
            <a className="btn small" href={run.remote_url} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> Open published post <ExternalLink size={13} />
            </a>
          ) : null}

          {run.status === 'preview' && onApprove && (
            <button
              className="btn"
              onClick={() => onApprove(run.id)}
              disabled={run.status === 'running'}
            >
              <Rocket size={15} /> Approve & Publish
            </button>
          )}

          {run.script?.scenes?.length > 0 && (
            <div className="agent-script">
              <b>{run.script.scenes.length} scenes</b>
              <ol>
                {run.script.scenes.map((scene, i) => (
                  <li key={i}>
                    <span>{scene.onScreen}</span>
                    <em>{scene.narration}</em>
                    {run.script.visualCredits?.[i] && (
                      <small className="agent-visual-credit">
                        Visual: {run.script.visualCredits[i]}
                        {scene.visualQuery ? ` · ${scene.visualQuery}` : ''}
                      </small>
                    )}
                  </li>
                ))}
              </ol>
              {run.script.tags?.length > 0 && (
                <div className="tag-cloud">
                  {run.script.tags.map((tag) => (
                    <span key={tag} className="tag-chip">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="agent-log">
            <b>Agent log</b>
            <ol>
              {log.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AgentPage() {
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState(null)
  const [billing, setBilling] = useState(null)
  const [runs, setRuns] = useState([])
  const [accounts, setAccounts] = useState([])
  const [topics, setTopics] = useState(null)
  const [options, setOptions] = useState(null)
  const [running, setRunning] = useState(false)
  const [analysis, setAnalysis] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [starting, setStarting] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [refreshingTopics, setRefreshingTopics] = useState(false)
  const [command, setCommand] = useState('')
  const [refYoutube, setRefYoutube] = useState('')
  const [refConcept, setRefConcept] = useState('')
  const [refOwnsRights, setRefOwnsRights] = useState(false)
  const [refFile, setRefFile] = useState(null)
  const [refBusy, setRefBusy] = useState(false)
  const [refBrief, setRefBrief] = useState(null)
  const [previewOnly, setPreviewOnly] = useState(false)
  const [activeTopicCategory, setActiveTopicCategory] = useState('')
  const [form, setForm] = useState(DEFAULT_FORM)
  const pollRef = useRef(null)

  const loadRuns = useCallback(async () => {
    try {
      const data = await api('/agent/runs')
      setRuns(data.items || [])
      setRunning(Boolean(data.running))
    } catch {
      // keep the last snapshot
    }
  }, [])

  const scan = useCallback(async (quiet = false) => {
    setScanning(true)
    try {
      const data = await api('/agent/analysis')
      setAnalysis(data.analysis)
      if (!quiet) toast.success('Channel and trending scan complete')
    } catch (err) {
      if (!quiet) toast.error(err.message)
      setAnalysis((current) => current || { error: err.message })
    } finally {
      setScanning(false)
    }
  }, [])

  const loadBilling = useCallback(async () => {
    try {
      const data = await api('/billing/me')
      setBilling(data)
    } catch {
      // billing is an enhancement; the studio still works
    }
  }, [])

  const loadTopics = useCallback(async (overrides = {}) => {
    setRefreshingTopics(true)
    try {
      const params = new URLSearchParams({
        niche: overrides.niche ?? form.niche ?? '',
        region: overrides.region ?? form.region ?? 'IN',
      })
      const data = await api(`/agent/topics?${params}`)
      setTopics(data)
      const selected =
        overrides.category ??
        form.topic_category ??
        data.selected ??
        data.categories?.[0]?.id ??
        ''
      setActiveTopicCategory(selected)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setRefreshingTopics(false)
    }
  }, [form.niche, form.region, form.topic_category])

  useEffect(() => {
    let alive = true
    async function boot() {
      try {
        const [settingsData, accountsData, billingData, topicsData, optionsData] = await Promise.all([
          api('/agent/settings'),
          api('/accounts'),
          api('/billing/me'),
          api('/agent/topics').catch(() => null),
          api('/agent/options').catch(() => null),
        ])
        if (!alive) return
        const next = formFromSettings(settingsData.settings)
        setSettings(settingsData.settings)
        setForm(next)
        setRunning(Boolean(settingsData.running))
        setAccounts(accountsData.items || [])
        setBilling(billingData)
        setTopics(topicsData)
        setOptions(optionsData)
        setActiveTopicCategory(
          next.topic_category || topicsData?.selected || topicsData?.categories?.[0]?.id || '',
        )
      } catch (err) {
        toast.error(err.message)
      } finally {
        if (alive) setLoading(false)
      }
    }
    boot()
    loadRuns()
    scan(true)
    return () => {
      alive = false
    }
  }, [loadRuns, scan])

  useEffect(() => {
    pollRef.current = setInterval(() => {
      loadRuns()
    }, 4000)
    return () => clearInterval(pollRef.current)
  }, [loadRuns])

  async function saveSettings(next = form) {
    setSaving(true)
    try {
      const data = await api('/agent/settings', { method: 'PUT', body: next })
      setSettings((current) => ({ ...current, ...data.settings }))
      setForm(formFromSettings(data.settings))
      await loadBilling()
      toast.success(data.settings.enabled ? 'Auto Pilot is on — it will upload on its own' : 'Settings saved')
      return true
    } catch (err) {
      toast.error(err.message)
      return false
    } finally {
      setSaving(false)
    }
  }

  async function toggleAutopilot() {
    if (!form.enabled && !billing?.plan?.limits?.autopilot && !billing?.admin) {
      toast.error('Auto Pilot is available on Creator and Studio plans.')
      return
    }
    const next = { ...form, enabled: !form.enabled }
    setForm(next)
    const saved = await saveSettings(next)
    if (!saved) setForm(formFromSettings(settings || form))
  }

  async function analyzeRef() {
  if (!refYoutube && !refFile) return
  setRefBusy(true)
  try {
    const formData = new FormData()
    if (refYoutube) formData.append('youtubeLink', refYoutube)
    if (refFile) formData.append('file', refFile)
    if (refConcept) formData.append('concept', refConcept)
    formData.append('ownsRights', String(refOwnsRights))
    const res = await api('/agent/reference/analyze', {
      method: 'POST',
      body: formData,
    })
    setRefBrief(res)
    if (res.styleBrief?.conceptGuard) {
      setCommand(res.concept || '')
    }
  } catch (err) {
    toast.error(err?.message || 'Reference analysis failed')
  } finally {
    setRefBusy(false)
  }
}

function handleRefFile(e) {
  if (e.target.files?.[0]) setRefFile(e.target.files[0])
}

const refFileInput = { current: null }

async function startRun() {
    if (starting || running) return
    if (!connectedPlatforms.length) {
      toast.error('Connect a channel in Accounts first.')
      return
    }
    if (form.target_platforms.length === 0) {
      toast.error('Choose at least one publishing platform.')
      return
    }
    setStarting(true)
    try {
      await api('/agent/run', {
        method: 'POST',
        body: {
          instruction: command.trim(),
          visibility: form.visibility,
          publish: !previewOnly,
          platforms: form.target_platforms,
          topic_category: activeTopicCategory || form.topic_category,
          language: form.language,
          voice: form.voice,
          style: form.style,
          music: form.music,
          transition: form.transition,
          caption_style: form.caption_style,
          aspect: form.aspect,
          duration: form.duration,
          watermark: form.watermark,
          visual_mode: form.visual_mode,
          video_engine: form.video_engine,
          max_animated_scenes: Number(form.max_animated_scenes || 0),
          character_preset: form.character_preset,
          character_prompt: form.character_prompt,
          motion: form.motion,
          production_mode: form.production_mode,
        },
      })
      setCommand('')
      await loadBilling()
      toast.success(previewOnly ? 'Agent started — preview only, no upload' : 'Agent started — it will make and publish the video')
      await loadRuns()
    } catch (err) {
      if (err.data?.code === 'QUOTA_REACHED') {
        toast.error('Monthly AI video limit reached. Upgrade your plan to continue.')
      } else {
        toast.error(err.message)
      }
    } finally {
      setStarting(false)
    }
  }

  async function scheduleNext() {
    setScheduling(true)
    try {
      const data = await api('/agent/schedule', { method: 'POST' })
      toast.success(`Next slot: ${new Date(data.next_run_at).toLocaleString()}`)
      const fresh = await api('/agent/settings')
      setSettings(fresh.settings)
      setForm(formFromSettings(fresh.settings))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setScheduling(false)
    }
  }

  async function approveRun(runId) {
    if (!runId) return
    try {
      const res = await api(`/agent/approve/${runId}`, { method: 'POST' })
      toast.success(res.run?.status === 'published' ? 'Video approved and published!' : 'Approval processed')
      await loadRuns()
      await loadBilling()
    } catch (err) {
      toast.error(err.message || 'Approval failed')
    }
  }

  function pickTopic(idea, category = activeTopicCategory) {
    setCommand(idea)
    setForm((current) => ({ ...current, topic_category: category }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function randomTopic() {
    const all = (topics?.categories || []).flatMap((category) =>
      category.ideas.map((idea) => ({ idea, category: category.id })),
    )
    if (!all.length) return
    const pick = all[Math.floor(Math.random() * all.length)]
    setActiveTopicCategory(pick.category)
    pickTopic(pick.idea, pick.category)
  }

  function togglePlatform(platform) {
    const selected = form.target_platforms.includes(platform)
    if (selected && form.target_platforms.length === 1) {
      toast.error('Keep at least one publishing platform selected.')
      return
    }
    setForm({
      ...form,
      target_platforms: selected
        ? form.target_platforms.filter((item) => item !== platform)
        : [...form.target_platforms, platform],
    })
  }

  if (loading) return <PageLoader label="Waking up your agent studio…" />

  const channel = analysis?.channel
  const trending = analysis?.trending || []
  const bestSlot = analysis?.suggestions?.top?.[0]
  const active = running || runs.some((run) => run.status === 'queued' || run.status === 'running')
  const connectedPlatforms = Array.from(new Set(accounts.map((account) => account.platform)))
  const platformOptions = options?.platforms || FALLBACK_OPTIONS.platforms
  const languages = options?.languages || FALLBACK_OPTIONS.languages
  const voices = options?.voices || FALLBACK_OPTIONS.voices
  const styles = options?.styles || FALLBACK_OPTIONS.styles
  const musicOptions = options?.music || FALLBACK_OPTIONS.music
  const transitions = options?.transitions || FALLBACK_OPTIONS.transitions
  const captionStyles = options?.captionStyles || FALLBACK_OPTIONS.captionStyles
  const aspects = options?.aspects || FALLBACK_OPTIONS.aspects
  const durations = options?.durations || FALLBACK_OPTIONS.durations
  const visualModes = options?.visualModes || FALLBACK_OPTIONS.visualModes
  const characterPresets = options?.characterPresets || FALLBACK_OPTIONS.characterPresets
  const motions = options?.motions || FALLBACK_OPTIONS.motions
  const cartoonAvailable =
    billing?.admin || ['creator', 'studio'].includes(billing?.plan?.id || options?.plan?.id)
  const plan = billing?.plan
  const usage = billing?.usage
  const quotaLeft = billing?.withinQuota !== false
  const activeCategory = topics?.categories?.find((category) => category.id === activeTopicCategory)
  const libraryIdeas = activeCategory?.ideas || []
  const maxPerDay = Math.min(10, Math.max(1, plan?.limits?.maxPerDay || 1))

  return (
    <div className="tool-page agent-page">
      <div className="page-head">
        <div>
          <h1>Auto Pilot studio</h1>
          <p>
            One line becomes a finished video with script, real trending visuals, AI voice, captions, music and
            transitions — then it publishes to every platform you choose.
          </p>
        </div>
        <div className="agent-head-badges">
          <Badge tone={active ? 'blue' : form.enabled ? 'good' : 'muted'} dot>
            {active ? 'Working now' : form.enabled ? 'Autopilot on' : 'Standby'}
          </Badge>
          <Link className="btn ghost small" to="/app/pricing">
            <CreditCard size={15} /> {plan?.name || 'Starter'} · {usage?.videos || 0}/{usage?.limit || 0}
          </Link>
        </div>
      </div>

      <section className="agent-hero">
        <div className="agent-hero-top">
          <span className="agent-orb">
            <Bot size={26} />
          </span>
          <div>
            <h2>Your always-on short-form studio.</h2>
            <p>
              Script, original AI visuals, Hinglish or multilingual voice, music, captions, transitions and
              multi-platform publishing — all automatic.
            </p>
          </div>
        </div>

        <input type="file" accept="image/*,video/*" style={{ display: 'none' }} ref={refFileInput} onChange={handleRefFile} />
<textarea
          className="agent-command"
          rows={3}
          placeholder="e.g. Make a short video about budget travel hacks for students"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) startRun()
          }}
        />

        <section className="card agent-reference">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Wand2 size={13} /> Make something like this
              </span>
              <h2>Create from a reference</h2>
            </div>
          </div>
          <div style={{ padding: '0 16px 16px 16px' }}>
            <p className="muted" style={{ marginBottom: 12 }}>
              Paste a YouTube link, or upload an image/screenshot/video. The AI studies the style and makes
              an <b>original</b> video with a new character and new story - it never copies another creator’s
              character or video.
            </p>
            <div className="agent-ref-row">
              <input
                className="input"
                placeholder="https://youtube.com/watch?v=... or youtu.be/..."
                value={refYoutube}
                onChange={(e) => setRefYoutube(e.target.value)}
              />
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={refOwnsRights}
                  onChange={(e) => setRefOwnsRights(e.target.checked)}
                />
                <span>I own this or have permission to use it</span>
              </label>
              <button className="btn" disabled={refBusy || !refYoutube && !refFile} onClick={analyzeRef}>
                {refBusy ? <Spinner size={15} /> : 'Analyze style'}
              </button>
            </div>
            <div style={{ marginTop: 10 }}>
              <label className="field-label">New concept (optional)</label>
              <input className="input" placeholder="e.g. a funny robot baking a cake" value={refConcept} onChange={(e) => setRefConcept(e.target.value)} />
            </div>
            <div style={{ marginTop: 10, color: '#b42318', fontSize: 12 }}>
              Output uses an original character inspired by the style. Copying another creator’s character or video is not supported.
            </div>
            {refBrief && (
              <div style={{ marginTop: 12, padding: 12, background: '#f5f5f5', borderRadius: 8, fontSize: 13 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Style understood by AI</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, fontSize: 12, color: '#555' }}>
                  <div><b>Art:</b> {refBrief.artStyle || '-'}</div>
                  <div><b>Colors:</b> {refBrief.colorPalette || '-'}</div>
                  <div><b>Character:</b> {refBrief.characterArchetype || '-'}</div>
                  <div><b>Camera:</b> {refBrief.cameraWork || '-'}</div>
                  <div><b>Pacing:</b> {refBrief.pacingCutsPer10s || '-'} cuts/10s</div>
                  <div><b>Hook:</b> {refBrief.hookType || '-'}</div>
                  <div><b>Caption:</b> {refBrief.captionStyle || '-'}</div>
                  <div><b>Music:</b> {refBrief.musicMood || '-'}</div>
                </div>
                <button className="btn small ghost" onClick={() => { setCommand(refConcept || ''); setRefBrief(null); }}>
                  Use this concept for a new video
                </button>
              </div>
            )}
          </div>
        </section>
        <div className="agent-examples">
          {EXAMPLES.map((example) => (
            <button key={example} className="tag-chip" onClick={() => setCommand(example)}>
              {example}
            </button>
          ))}
        </div>

        <div className="agent-hero-actions">
          <label className="agent-check">
            <input
              type="checkbox"
              checked={previewOnly}
              onChange={(e) => setPreviewOnly(e.target.checked)}
            />
            Preview only — do not publish
          </label>
          <label className="agent-check">
            <input
              type="checkbox"
              checked={form.production_mode}
              onChange={(e) => setForm({ ...form, production_mode: e.target.checked })}
            />
            Production mode — create story, then wait for my approval before publishing
          </label>
          <button className="btn big" onClick={startRun} disabled={starting || active || !quotaLeft}>
            {starting || active ? <Spinner /> : <Rocket size={18} />}
            {active ? 'Agent is working…' : !quotaLeft ? 'Monthly limit reached' : 'Run agent now'}
          </button>
        </div>

        {active && (
          <div className="agent-working">
            <Loader2 className="spin" size={16} />
            Rendering in the background. You can leave this page — it keeps going.
          </div>
        )}

        <div className="agent-plan-strip">
          <div>
            <span>
              <CreditCard size={14} /> {plan?.name || 'Starter'} plan
            </span>
            <b>
              {usage?.videos || 0} / {usage?.limit || 0} AI videos this month
            </b>
          </div>
          <div className="agent-plan-bar">
            <i style={{ width: `${usage?.percent || 0}%` }} />
          </div>
          <Link to="/app/pricing">
            {quotaLeft ? 'Manage plan' : 'Upgrade now'} <ExternalLink size={12} />
          </Link>
        </div>
      </section>

      <section className="card agent-library">
        <div className="card-head">
          <div>
            <span className="card-kicker">
              <BookOpen size={13} /> Topic library
            </span>
            <h2>Pick a ready idea or make it yours</h2>
          </div>
          <div className="agent-run-actions">
            <button className="btn small ghost" onClick={randomTopic}>
              <Shuffle size={15} /> Surprise me
            </button>
            <button
              className="btn small ghost"
              onClick={() => loadTopics({ category: activeTopicCategory })}
              disabled={refreshingTopics}
            >
              {refreshingTopics ? <Spinner size={15} /> : <RefreshCw size={15} />} Refresh
            </button>
          </div>
        </div>

        <div className="agent-lib-cats">
          {(topics?.categories || []).map((category) => (
            <button
              key={category.id}
              className={`agent-lib-cat ${activeTopicCategory === category.id ? 'on' : ''}`}
              onClick={() => {
                setActiveTopicCategory(category.id)
                setForm((current) => ({ ...current, topic_category: category.id }))
              }}
            >
              {category.label}
            </button>
          ))}
        </div>

        <div className="agent-lib-grid">
          {libraryIdeas.map((idea) => (
            <button key={idea} className="agent-idea" onClick={() => pickTopic(idea)}>
              <Sparkles size={14} />
              <span>{idea}</span>
              <Rocket size={13} />
            </button>
          ))}
        </div>

        {(topics?.suggested || []).length > 0 && (
          <div className="agent-lib-suggested">
            <b>For your niche</b>
            <div className="tag-cloud">
              {topics.suggested.slice(0, 6).map((idea) => (
                <button key={idea} className="tag-chip" onClick={() => setCommand(idea)}>
                  {idea}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="card agent-studio">
        <div className="card-head">
          <div>
            <span className="card-kicker">
              <Wand2 size={13} /> Creative studio
            </span>
            <h2>Voice, language, template and music</h2>
          </div>
          <Badge tone="blue">{optionLabel(styles, form.style)}</Badge>
        </div>

        <div className="agent-studio-grid">
          <Field label="Language" hint="script + voice">
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              {languages.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}{item.native && item.native !== item.label ? ` · ${item.native}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="AI voice">
            <select value={form.voice} onChange={(e) => setForm({ ...form, voice: e.target.value })}>
              {voices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} · {item.tone}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Template">
            <select value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })}>
              {styles.map((item) => (
                <option key={item.id} value={item.id} title={item.desc}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Background music">
            <select value={form.music} onChange={(e) => setForm({ ...form, music: e.target.value })}>
              {musicOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Transitions">
            <select value={form.transition} onChange={(e) => setForm({ ...form, transition: e.target.value })}>
              {transitions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Captions">
            <select value={form.caption_style} onChange={(e) => setForm({ ...form, caption_style: e.target.value })}>
              {captionStyles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Video length">
            <select value={form.duration} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })}>
              {durations.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label} · {item.detail}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Aspect ratio">
            <select value={form.aspect} onChange={(e) => setForm({ ...form, aspect: e.target.value })}>
              {aspects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Watermark" hint="optional">
            <input
              value={form.watermark}
              onChange={(e) => setForm({ ...form, watermark: e.target.value })}
              placeholder="e.g. @botbanny"
              maxLength={80}
            />
          </Field>
          <Field label="Camera movement">
            <select value={form.motion} onChange={(e) => setForm({ ...form, motion: e.target.value })}>
              {motions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="agent-visual-mode">
          <span className="card-kicker">
            <Sparkles size={13} /> Visuals
          </span>
          <div className="agent-mode-pills">
            {visualModes.map((item) => {
              const locked = item.id === 'cartoon' && !cartoonAvailable
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`agent-mode-pill ${form.visual_mode === item.id ? 'active' : ''} ${locked ? 'locked' : ''}`}
                  onClick={() => {
                    if (locked) {
                      toast.error('AI cartoon videos are available on Creator and Studio plans.')
                      return
                    }
                    setForm({ ...form, visual_mode: item.id })
                  }}
                  title={item.desc}
                >
                  <b>{item.label}</b>
                  <span>{item.desc}</span>
                  {locked && <em>Creator + Studio</em>}
                </button>
              )
            })}
          </div>
        </div>

        {form.visual_mode === 'cartoon' && (
          <div className="agent-cartoon-panel">
            <Field label="Character" hint="the same character appears in every scene">
              <div className="agent-character-chips">
                {characterPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`agent-chip ${form.character_preset === preset.id ? 'active' : ''}`}
                    onClick={() => setForm({ ...form, character_preset: preset.id, character_prompt: '' })}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Custom character" hint="optional — overrides the preset">
              <input
                value={form.character_prompt}
                onChange={(e) => setForm({ ...form, character_prompt: e.target.value })}
                placeholder="e.g. a chubby orange cat wearing a red cap and blue overalls"
                maxLength={600}
              />
            </Field>
          </div>
        )}

        <div className="agent-studio-preview">
          <span className={`agent-style-swatch ${form.style}`} />
          <div>
            <b>{optionLabel(styles, form.style)} template</b>
            <span>
              {optionLabel(visualModes, form.visual_mode)} · {optionLabel(languages, form.language)} · {form.voice} ·{' '}
              {optionLabel(musicOptions, form.music)} · {optionLabel(captionStyles, form.caption_style)} captions ·{' '}
              {form.aspect}
            </span>
          </div>
          <button className="btn small ghost" onClick={() => saveSettings()} disabled={saving}>
            {saving ? <Spinner size={15} /> : <Check size={15} />} Save studio
          </button>
        </div>
      </section>

      <div className="tool-split">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <TrendingUp size={13} /> Trending radar
              </span>
              <h2>What YouTube is watching</h2>
            </div>
            <button className="btn small ghost" onClick={() => scan()} disabled={scanning}>
              {scanning ? <Spinner size={15} /> : <RefreshCw size={15} />} Scan
            </button>
          </div>

          {!analysis && scanning && (
            <div className="agent-scanning">
              <Spinner size={20} /> Reading your channel and YouTube trends…
            </div>
          )}

          {analysis?.error && (
            <div className="agent-empty">
              <AlertCircle size={22} />
              <b>Connect a YouTube channel first</b>
              <p>{analysis.error}</p>
              <Link to="/app/accounts" className="btn small">
                <Youtube size={15} /> Go to Accounts
              </Link>
            </div>
          )}

          {channel && (
            <>
              <div className="agent-channel">
                <span className="agent-channel-avatar">
                  <Youtube size={18} />
                </span>
                <div>
                  <b>{channel.title}</b>
                  <span>
                    {formatNumber(channel.subscribers)} subscribers · {formatNumber(channel.videos)} videos ·{' '}
                    {formatNumber(channel.views)} views
                  </span>
                </div>
                {bestSlot && (
                  <span className="agent-slot">
                    <Clock3 size={13} /> {bestSlot.local}
                  </span>
                )}
              </div>

              {trending.length > 0 && (
                <div className="agent-block">
                  <div className="row-between">
                    <b>Rising videos</b>
                    <span className="muted">last 21 days</span>
                  </div>
                  <div className="agent-trending">
                    {trending.slice(0, 6).map((video) => (
                      <div key={video.id} className="agent-trend">
                        <span className="agent-trend-score">{Math.round(video.score * 10) / 10}</span>
                        <div>
                          <b>{truncate(video.title, 74)}</b>
                          <span>
                            {video.channel}
                            {video.views ? ` · ${formatNumber(video.views)} views` : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="muted agent-note">
                The agent reads these signals before every run. Pick a topic library category above to guide
                Auto Pilot, or type an instruction for an exact video.
              </p>
            </>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Settings2 size={13} /> Autopilot
              </span>
              <h2>Hands-off settings</h2>
            </div>
            <Badge tone={form.enabled ? 'good' : 'muted'}>{form.enabled ? 'On' : 'Off'}</Badge>
          </div>

          <button
            className={`agent-toggle ${form.enabled ? 'on' : ''}`}
            onClick={toggleAutopilot}
            disabled={saving}
          >
            <span className="agent-toggle-track">
              <i />
            </span>
            <span>
              <b>{form.enabled ? 'Auto Pilot is running' : 'Turn on Auto Pilot'}</b>
              <em>
                {form.enabled
                  ? 'It will create and publish videos on schedule without asking.'
                  : plan?.limits?.autopilot || billing?.admin
                    ? 'When on, the agent publishes on its own at the best time.'
                    : 'Creator and Studio plans include Auto Pilot.'}
              </em>
            </span>
          </button>

          <div className="field-row">
            <Field label="Niche" hint="guides topic choice">
              <input
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
                placeholder="e.g. AI tools, tech news, motivation"
              />
            </Field>
            <Field label="Region">
              <select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
                {REGIONS.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="field-row">
            <Field label="Upload visibility">
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            </Field>
            <Field label="Max uploads / day" hint={`plan allows ${maxPerDay}`}>
              <input
                type="number"
                min="1"
                max={maxPerDay}
                value={form.max_per_day}
                onChange={(e) => setForm({ ...form, max_per_day: Number(e.target.value) })}
              />
            </Field>
          </div>

          <div className="agent-publish">
            <div className="row-between">
              <b>
                <MonitorPlay size={14} /> Publish to
              </b>
              <span className="muted small">{connectedPlatforms.length} connected</span>
            </div>
            {!connectedPlatforms.length && (
              <p className="agent-publish-empty">
                No channels connected yet. <Link to="/app/accounts">Connect one</Link> to publish.
              </p>
            )}
            <div className="agent-platform-grid">
              {platformOptions.map((platform) => {
                const connected = connectedPlatforms.includes(platform.id)
                const checked = form.target_platforms.includes(platform.id)
                return (
                  <label
                    key={platform.id}
                    className={`agent-platform ${checked && connected ? 'on' : ''} ${connected ? '' : 'is-off'}`}
                    title={connected ? `Publish to ${platform.label}` : `Connect ${platform.label} in Accounts`}
                  >
                    <input
                      type="checkbox"
                      checked={checked && connected}
                      disabled={!connected}
                      onChange={() => togglePlatform(platform.id)}
                    />
                    <PlatformIcon platform={platform.id} size={28} />
                    <span>{platform.label}</span>
                    {checked && connected && <Check size={13} />}
                  </label>
                )
              })}
            </div>
            {(options?.platforms || []).some((platform) => !platform.configured) && (
              <p className="muted agent-publish-note">
                Some platform keys are not configured. Their uploads will fail until you add API keys.
              </p>
            )}
          </div>

          <div className="form-actions">
            <button className="btn ghost" onClick={scheduleNext} disabled={scheduling}>
              {scheduling ? <Spinner size={16} /> : <Clock3 size={16} />} Find next slot
            </button>
            <button className="btn" onClick={() => saveSettings()} disabled={saving}>
              {saving ? <Spinner /> : <CheckCircle2 size={17} />} Save settings
            </button>
          </div>

          <div className="kv-list agent-meta">
            <div className="kv">
              <span>Last run</span>
              <b>{settings?.last_run_at ? relativeTime(settings.last_run_at) : 'never'}</b>
            </div>
            <div className="kv">
              <span>Next scheduled</span>
              <b>
                {settings?.next_run_at
                  ? new Date(settings.next_run_at).toLocaleString()
                  : form.enabled
                    ? 'picks the best slot automatically'
                    : 'off'}
              </b>
            </div>
            <div className="kv">
              <span>Daily cap</span>
              <b>{form.max_per_day} video{form.max_per_day === 1 ? '' : 's'}</b>
            </div>
            <div className="kv">
              <span>Monthly quota</span>
              <b>
                {usage?.remaining || 0} left of {usage?.limit || 0}
                {plan?.price ? ` · ${inr(plan.price)}/mo` : ''}
              </b>
            </div>
          </div>

          <p className="muted agent-note">
            The agent checks every 5 minutes. It starts only when Auto Pilot is on, the daily cap is open and
            the best publishing slot has arrived.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <span className="card-kicker">
              <Radio size={13} /> Agent runs
            </span>
            <h2>History</h2>
          </div>
          <div className="agent-run-actions">
            {active && (
              <span className="agent-live">
                <i /> live
              </span>
            )}
            <button className="btn small ghost" onClick={loadRuns}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        {!runs.length ? (
          <div className="agent-empty">
            <Sparkles size={22} />
            <b>No runs yet</b>
            <p>Give the agent one line above, or turn on Auto Pilot and let it choose.</p>
          </div>
        ) : (
          <div className="agent-runs">
            {runs.map((run) => (
              <RunCard key={run.id} run={run} onApprove={approveRun} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
