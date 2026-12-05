import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  KeyRound,
  Link2,
  Link2Off,
  Plug,
  ShieldCheck,
  Sparkles,
  Unplug,
  Wand2,
  Youtube,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { formatDate, relativeTime } from '../lib/format'
import { PlatformIcon } from '../components/Brand'
import { Badge, EmptyState, Modal, PageLoader, Spinner } from '../components/UI'

const PLATFORMS = [
  {
    id: 'youtube',
    name: 'YouTube',
    sub: 'Videos and Shorts',
    color: '#ff0033',
    ready: true,
    help: 'Upload long-form videos and vertical Shorts straight to your channel.',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    sub: 'Posts, carousels and reels',
    color: '#e1306c',
    ready: true,
    help: 'Publish feed images, carousels and reels to an Instagram Business account.',
  },
  {
    id: 'facebook',
    name: 'Facebook Page',
    sub: 'Feed posts, photos and videos',
    color: '#1877f2',
    ready: true,
    help: 'Publish text, photos and videos to any Facebook Page you manage.',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    sub: 'Posts with media',
    color: '#111111',
    ready: true,
    help: 'Publish short posts to X with optional image or video attachments.',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    sub: 'Channels and groups',
    color: '#2aabee',
    ready: true,
    help: 'Post to a Telegram channel or group using your own bot token.',
  },
]

export default function Accounts() {
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const [accounts, setAccounts] = useState([])
  const [config, setConfig] = useState(null)
  const [creds, setCreds] = useState({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [disconnect, setDisconnect] = useState(null)
  const [guide, setGuide] = useState('youtube')
  const [telegramOpen, setTelegramOpen] = useState(false)
  const [telegramForm, setTelegramForm] = useState({ botToken: '', chatId: '' })
  const [keysOpen, setKeysOpen] = useState(null) // platform id
  const [keysForm, setKeysForm] = useState({ client_id: '', client_secret: '' })

  async function load() {
    try {
      const [acc, cfg, pc] = await Promise.all([api('/accounts'), api('/config'), api('/platform-credentials').catch(() => ({ items: {} }))])
      setAccounts(acc.items)
      setConfig(cfg)
      setCreds(pc.items || {})
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const connected = search.get('connected')
    const error = search.get('error')
    const name = search.get('name')
    if (connected) {
      toast.success(`${name || connected} connected successfully`)
      setSearch({}, { replace: true })
      load()
    } else if (error) {
      toast.error(error)
      setSearch({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function connectReal(platform) {
    setBusy(platform)
    try {
      const { url } = await api(`/oauth/${platform}/url`)
      window.location.href = url
    } catch (err) {
      toast.error(err.message)
      setBusy('')
    }
  }

  async function connectDemo() {
    setBusy('demo')
    try {
      await api('/accounts/demo', { method: 'POST' })
      toast.success('Demo accounts connected')
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (!disconnect) return
    setBusy(disconnect.id)
    try {
      await api(`/accounts/${disconnect.id}`, { method: 'DELETE' })
      toast.success('Account disconnected')
      setDisconnect(null)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function connectTelegram() {
    if (!telegramForm.botToken.trim() || !telegramForm.chatId.trim()) {
      toast.error('Bot token and chat id are both required.')
      return
    }
    setBusy('telegram')
    try {
      await api('/accounts/telegram', { method: 'POST', body: telegramForm })
      toast.success('Telegram connected')
      setTelegramOpen(false)
      setTelegramForm({ botToken: '', chatId: '' })
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  function openKeys(platform) {
    const c = creds[platform] || {}
    setKeysForm({
      client_id: c.source === 'user' ? '' : '',
      client_secret: '',
      // we don't show existing secret; show masked hint via placeholder
      _hasSecret: Boolean(c.has_secret),
      _source: c.source || null,
      _masked: c.client_id || '',
    })
    setKeysOpen(platform)
  }

  async function saveKeys() {
    if (!keysOpen) return
    const platform = keysOpen
    const body = {
      client_id: keysForm.client_id.trim(),
      client_secret: keysForm.client_secret.trim(),
    }
    if (!body.client_id && !keysForm._masked) {
      toast.error(platform === 'x' ? 'Client ID is required.' : 'App ID / Client ID is required.')
      return
    }
    if (!body.client_secret && !keysForm._hasSecret) {
      toast.error('Secret is required.')
      return
    }
    setBusy(`keys-${platform}`)
    try {
      await api(`/platform-credentials/${platform}`, { method: 'PUT', body })
      toast.success(`${PLATFORMS.find((p) => p.id === platform)?.name || platform} keys saved`)
      setKeysOpen(null)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  async function removeKeys(platform) {
    setBusy(`keys-${platform}`)
    try {
      await api(`/platform-credentials/${platform}`, { method: 'DELETE' })
      toast.success('Saved keys removed')
      setKeysOpen(null)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  if (loading) return <PageLoader label="Loading accounts…" />

  const byPlatform = (platform) => accounts.filter((a) => a.platform === platform)
  const hasDemo = accounts.some((a) => a.demo)

  return (
    <div className="accounts-page">
      <div className="page-head">
        <div>
          <h1>Accounts</h1>
          <p>Connect the channels you want PostPilot to publish to.</p>
        </div>
        {config?.demoMode && (
          <button className="btn ghost" onClick={connectDemo} disabled={Boolean(busy)}>
            {busy === 'demo' ? <Spinner /> : <Wand2 size={17} />} Add demo accounts
          </button>
        )}
      </div>

      {config?.demoMode && (
        <div className="notice y">
          <span className="notice-ico">
            <Sparkles size={18} />
          </span>
          <div>
            <b>Demo mode is on</b>
            <p>
              Without API keys, publishing is simulated so you can test the full flow. Add your own platform app keys from each card's <b>App keys</b> button to upload for real.
            </p>
          </div>
          <a className="btn ghost small" href="#setup">
            Setup guide <ArrowRight size={15} />
          </a>
        </div>
      )}

      {config && !config.demoMode && (
        <div className="notice g">
          <span className="notice-ico">
            <ShieldCheck size={18} />
          </span>
          <div>
            <b>Live mode</b>
            <p>
              Demo accounts are disabled. Every publish goes to the real channel you connect — connect
              YouTube or Instagram below to get started.
            </p>
          </div>
          <a className="btn ghost small" href="#setup">
            Setup guide <ArrowRight size={15} />
          </a>
        </div>
      )}

      <div className="pf-cards">
        {PLATFORMS.map((platform) => {
          const connected = byPlatform(platform.id)
          const configured = config?.platforms?.[platform.id]?.configured
          return (
            <section key={platform.id} className={`pf-card ${connected.length ? 'is-connected' : ''}`}>
              <div className="pf-card-top">
                <PlatformIcon platform={platform.id} size={52} />
                <div>
                  <h2>{platform.name}</h2>
                  <span>{platform.sub}</span>
                </div>
                {connected.length > 0 ? (
                  <Badge tone="good" dot>
                    Connected
                  </Badge>
                ) : platform.ready ? (
                  <Badge tone="muted">Not connected</Badge>
                ) : (
                  <Badge tone="muted">Soon</Badge>
                )}
              </div>

              {connected.length > 0 ? (
                <div className="pf-accounts">
                  {connected.map((account) => (
                    <div key={account.id} className="pf-account">
                      <span className="pf-account-avatar">
                        {account.avatar_url ? (
                          <img src={account.avatar_url} alt="" />
                        ) : (
                          <PlatformIcon platform={account.platform} size={34} />
                        )}
                      </span>
                      <div>
                        <b>{account.account_name || `${platform.name} account`}</b>
                        <span>
                          {account.demo ? 'Demo account · simulated publishing' : 'Live account'}
                          {account.created ? ` · added ${relativeTime(account.created)}` : ''}
                        </span>
                      </div>
                      <button className="icon-btn" title="Disconnect" onClick={() => setDisconnect(account)}>
                        <Unplug size={17} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="pf-card-help">{platform.help || 'This platform will be added in a future update.'}</p>
              )}

              <div className="pf-card-actions">
                {platform.ready ? (
                  <>
                    {platform.id === 'telegram' ? (
                      <button
                        className="btn small"
                        onClick={() => setTelegramOpen(true)}
                        disabled={Boolean(busy)}
                      >
                        {busy === 'telegram' ? <Spinner /> : <Plug size={16} />}
                        {connected.length ? 'Add another' : 'Connect'}
                      </button>
                    ) : (
                      <button
                        className="btn small"
                        onClick={() => connectReal(platform.id)}
                        disabled={!configured || Boolean(busy)}
                        title={configured ? 'Connect with the official login' : 'Add your app keys first'}
                      >
                        {busy === platform.id ? <Spinner /> : <Plug size={16} />}
                        {connected.length ? 'Add another' : 'Connect'}
                      </button>
                    )}
                    {platform.id !== 'telegram' && (
                      <button className="btn ghost small" onClick={() => openKeys(platform.id)} disabled={Boolean(busy)}>
                        <KeyRound size={15} /> {configured ? 'App keys' : 'Add app keys'}
                      </button>
                    )}
                    {config?.demoMode && (
                      <button className="btn ghost small" onClick={connectDemo} disabled={Boolean(busy)}>
                        <Wand2 size={15} /> Demo
                      </button>
                    )}
                    <a className="text-link small" href="#setup" onClick={() => setGuide(platform.id)}>
                      Setup <ArrowRight size={14} />
                    </a>
                  </>
                ) : (
                  <button className="btn ghost small" disabled>
                    Coming soon
                  </button>
                )}
              </div>

              {platform.ready && !configured && platform.id !== 'telegram' && (
                <div className="pf-card-note">
                  <KeyRound size={14} />
                  {config?.demoMode
                    ? 'App keys missing — add your keys to connect for real (demo works meanwhile).'
                    : 'App keys missing — add your Client ID/Secret to connect this platform.'}
                </div>
              )}
              {platform.ready && configured && creds[platform.id]?.source === 'user' && (
                <div className="pf-card-note">
                  <ShieldCheck size={14} /> Using your saved app keys (stored in your account).
                </div>
              )}
            </section>
          )
        })}
      </div>

      {!accounts.length && (
        <EmptyState
          icon={Link2}
          title="No channels connected"
          text={
            config?.demoMode
              ? 'Use the demo accounts to explore, or add real YouTube and Instagram credentials.'
              : 'Connect your YouTube or Instagram channel to start publishing for real.'
          }
          action={
            config?.demoMode ? (
              <button className="btn small" onClick={connectDemo}>
                <Wand2 size={16} /> Connect demo accounts
              </button>
            ) : (
              <a className="btn small" href="#setup">
                Open setup guide <ArrowRight size={15} />
              </a>
            )
          }
        />
      )}

      <section id="setup" className="card setup-card">
        <div className="card-head">
          <div>
            <span className="card-kicker">
              <ShieldCheck size={13} /> Real connections
            </span>
            <h2>Setup guide</h2>
          </div>
          <Badge tone={hasDemo ? 'warn' : 'muted'}>
            {hasDemo ? 'Demo accounts active' : 'Waiting for keys'}
          </Badge>
        </div>

        <div className="guide-tabs">
          <button className={guide === 'youtube' ? 'on' : ''} onClick={() => setGuide('youtube')}>
            <PlatformIcon platform="youtube" size={22} /> YouTube
          </button>
          <button className={guide === 'instagram' ? 'on' : ''} onClick={() => setGuide('instagram')}>
            <PlatformIcon platform="instagram" size={22} /> Instagram
          </button>
          <button className={guide === 'facebook' ? 'on' : ''} onClick={() => setGuide('facebook')}>
            <PlatformIcon platform="facebook" size={22} /> Facebook
          </button>
          <button className={guide === 'x' ? 'on' : ''} onClick={() => setGuide('x')}>
            <PlatformIcon platform="x" size={22} /> X
          </button>
          <button className={guide === 'telegram' ? 'on' : ''} onClick={() => setGuide('telegram')}>
            <PlatformIcon platform="telegram" size={22} /> Telegram
          </button>
          <button className={guide === 'public' ? 'on' : ''} onClick={() => setGuide('public')}>
            <Link2 size={18} /> Public media URL
          </button>
        </div>

        {guide === 'youtube' && (
          <ol className="guide">
            <li>
              <b>Create a Google Cloud project</b>
              <span>
                Open <a href="https://console.cloud.google.com" target="_blank" rel="noreferrer">console.cloud.google.com</a>{' '}
                → New Project.
              </span>
            </li>
            <li>
              <b>Enable YouTube Data API v3</b>
              <span>APIs &amp; Services → Library → search “YouTube Data API v3” → Enable.</span>
            </li>
            <li>
              <b>Configure the OAuth consent screen</b>
              <span>External → add your Google account as a test user.</span>
            </li>
            <li>
              <b>Create OAuth credentials</b>
              <span>
                Credentials → Create credentials → OAuth client ID → Web application. Add this redirect
                URI:
                <code>{config?.publicUrl}/api/oauth/youtube/callback</code>
              </span>
            </li>
            <li>
              <b>Save keys in PostPilot</b>
              <span>
                Click <b>App keys</b> on the YouTube card above and paste your <b>Client ID</b> and <b>Client Secret</b>.
                Keys are saved in your account (not in <code>.env</code>). Then press <b>Connect</b>.
              </span>
            </li>
          </ol>
        )}

        {guide === 'instagram' && (
          <ol className="guide">
            <li>
              <b>Create a Meta developer app</b>
              <span>
                Go to <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps</a>{' '}
                → Create app → Business.
              </span>
            </li>
            <li>
              <b>Add Facebook Login for Business</b>
              <span>Add the product, then create a configuration with the Instagram permissions.</span>
            </li>
            <li>
              <b>Use an Instagram Business/Creator account</b>
              <span>It must be linked to a Facebook Page you manage. Personal accounts cannot publish via API.</span>
            </li>
            <li>
              <b>Add the redirect URI</b>
              <code>{config?.publicUrl}/api/oauth/instagram/callback</code>
              <span>Permissions: instagram_basic, instagram_content_publish, pages_show_list, pages_read_engagement, business_management.</span>
            </li>
            <li>
              <b>Save keys in PostPilot</b>
              <span>
                Click <b>App keys</b> on the Instagram or Facebook card above and paste your <b>Meta App ID</b> and <b>App Secret</b>.
                The same Meta app works for both Instagram and Facebook. Then press <b>Connect</b>.
              </span>
            </li>
          </ol>
        )}

        {guide === 'facebook' && (
          <ol className="guide">
            <li>
              <b>Use the same Meta app</b>
              <span>
                Facebook uses the same <code>META_APP_ID</code> / <code>META_APP_SECRET</code> as Instagram.
                Add the product “Facebook Login for Business” and request the pages permissions.
              </span>
            </li>
            <li>
              <b>Add the redirect URI</b>
              <code>{config?.publicUrl}/api/oauth/facebook/callback</code>
              <span>Permissions: pages_show_list, pages_read_engagement, pages_manage_posts, business_management.</span>
            </li>
            <li>
              <b>Connect your Page</b>
              <span>
                Press Connect and approve access. Every Page you manage is added as a separate account you
                can publish to.
              </span>
            </li>
            <li>
              <b>Public media URL needed</b>
              <span>
                Facebook downloads photos and videos from a public HTTPS link — set <code>PUBLIC_URL</code>{' '}
                before posting media.
              </span>
            </li>
          </ol>
        )}

        {guide === 'x' && (
          <ol className="guide">
            <li>
              <b>Create an app on developer.x.com</b>
              <span>
                Open <a href="https://developer.x.com" target="_blank" rel="noreferrer">developer.x.com</a> → My
                Apps → create an app with “Read and write” permissions.
              </span>
            </li>
            <li>
              <b>Set the OAuth 2.0 settings</b>
              <span>
                App settings → User authentication settings → enable OAuth 2.0, app type “Web App”, callback
                URL:
              </span>
              <code>{config?.publicUrl}/api/oauth/x/callback</code>
              <span>Permissions: tweet.read, tweet.write, users.read, offline.access.</span>
            </li>
            <li>
              <b>Save keys in PostPilot</b>
              <span>
                Click <b>App keys</b> on the X card above and paste your <b>Client ID</b> and <b>Client Secret</b>.
                Then press <b>Connect</b>.
              </span>
            </li>
          </ol>
        )}

        {guide === 'telegram' && (
          <ol className="guide">
            <li>
              <b>Create a bot</b>
              <span>
                Message <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> →{' '}
                <code>/newbot</code> → copy the bot token.
              </span>
            </li>
            <li>
              <b>Add the bot to your channel</b>
              <span>
                Make the bot an admin of the channel (or group) so it can post. Get the chat id — for a
                channel it looks like <code>-1001234567890</code>, for a public channel you can use{' '}
                <code>@yourchannel</code>.
              </span>
            </li>
            <li>
              <b>Press Connect</b>
              <span>
                Paste the bot token and the chat id. No extra API keys needed — the token is stored in
                PocketBase and only used for the Bot API.
              </span>
            </li>
          </ol>
        )}

        {guide === 'public' && (
          <div className="guide-public">
            <div className="notice blue">
              <span className="notice-ico">
                <CircleAlert size={18} />
              </span>
              <div>
                <b>Instagram fetches media from a public URL</b>
                <p>
                  Meta downloads your image/video from the internet before publishing. On localhost,
                  start a tunnel and set <code>PUBLIC_URL</code> to its HTTPS address.
                </p>
              </div>
            </div>
            <div className="code-block">
              <div>
                <span>Cloudflare quick tunnel</span>
                <code>cloudflared tunnel --url http://localhost:8787</code>
              </div>
              <div>
                <span>Then in .env</span>
                <code>PUBLIC_URL=https://your-tunnel.trycloudflare.com</code>
              </div>
              <div>
                <span>Restart</span>
                <code>npm run dev</code>
              </div>
            </div>
            <p className="muted small">
              The app never stores a tunnel URL permanently. For production, point PUBLIC_URL at your
              real HTTPS domain.
            </p>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(disconnect)}
        onClose={() => setDisconnect(null)}
        title="Disconnect this account?"
        subtitle="Scheduled posts that target this account will fail until you reconnect it."
        width={440}
      >
        <div className="confirm-actions">
          <button className="btn ghost" onClick={() => setDisconnect(null)}>
            Cancel
          </button>
          <button className="btn danger" onClick={remove} disabled={Boolean(busy)}>
            {busy ? <Spinner /> : <Link2Off size={16} />} Disconnect
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(keysOpen)}
        onClose={() => setKeysOpen(null)}
        title={keysOpen ? `${PLATFORMS.find((p) => p.id === keysOpen)?.name || keysOpen} app keys` : 'App keys'}
        subtitle="Save your own app credentials. These are stored in your account and used only for your connections."
        width={560}
      >
        {keysOpen && (
          <div className="stack">
            <div className="inline-note">
              <KeyRound size={14} />
              <span>
                Redirect URI (use this in your {keysOpen === 'youtube' ? 'Google Cloud OAuth client' : keysOpen === 'x' ? 'X app settings' : 'Meta app settings'}):
                <code style={{ display: 'block', marginTop: 6 }}>{config?.publicUrl}/api/oauth/{keysOpen}/callback</code>
              </span>
            </div>
            <label className="field">
              <span className="field-label">{keysOpen === 'youtube' ? 'Google Client ID' : keysOpen === 'x' ? 'X Client ID' : 'Meta App ID'}</span>
              <input
                type="text"
                placeholder={keysForm._masked ? `Current: ${keysForm._masked} (leave blank to keep)` : (keysOpen === 'youtube' ? 'xxxx.apps.googleusercontent.com' : keysOpen === 'x' ? 'Your X client id' : 'Your Meta app id')}
                value={keysForm.client_id}
                onChange={(e) => setKeysForm((f) => ({ ...f, client_id: e.target.value }))}
              />
            </label>
            <label className="field">
              <span className="field-label">{keysOpen === 'youtube' ? 'Google Client Secret' : keysOpen === 'x' ? 'X Client Secret' : 'Meta App Secret'}</span>
              <input
                type="password"
                placeholder={keysForm._hasSecret ? 'Saved (leave blank to keep current secret)' : 'Paste secret here'}
                value={keysForm.client_secret}
                onChange={(e) => setKeysForm((f) => ({ ...f, client_secret: e.target.value }))}
              />
            </label>
            <div className="inline-note">
              <ShieldCheck size={14} /> Saved per your login. Other users cannot see your keys.
            </div>
            <div className="confirm-actions">
              {keysForm._source === 'user' && (
                <button className="btn ghost danger" onClick={() => removeKeys(keysOpen)} disabled={busy === `keys-${keysOpen}`}>
                  Remove
                </button>
              )}
              <button className="btn ghost" onClick={() => setKeysOpen(null)}>Cancel</button>
              <button className="btn" onClick={saveKeys} disabled={busy === `keys-${keysOpen}`}>
                {busy === `keys-${keysOpen}` ? <Spinner /> : <Check size={16} />} Save keys
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={telegramOpen}
        onClose={() => setTelegramOpen(false)}
        title="Connect Telegram"
        subtitle="Create a bot with @BotFather, add it to your channel, then paste the token and chat id."
        width={520}
      >
        <div className="stack">
          <label className="field">
            <span className="field-label">Bot token</span>
            <input
              type="text"
              placeholder="123456789:AAExxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              value={telegramForm.botToken}
              onChange={(e) => setTelegramForm((f) => ({ ...f, botToken: e.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">Chat id or channel</span>
            <input
              type="text"
              placeholder="-1001234567890 or @yourchannel"
              value={telegramForm.chatId}
              onChange={(e) => setTelegramForm((f) => ({ ...f, chatId: e.target.value }))}
            />
          </label>
          <div className="inline-note">
            <ShieldCheck size={14} /> The token is stored in PocketBase and only used to call the Telegram
            Bot API.
          </div>
          <div className="confirm-actions">
            <button className="btn ghost" onClick={() => setTelegramOpen(false)}>
              Cancel
            </button>
            <button className="btn" onClick={connectTelegram} disabled={busy === 'telegram'}>
              {busy === 'telegram' ? <Spinner /> : <Plug size={16} />} Connect
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
