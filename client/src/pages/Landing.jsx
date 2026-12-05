import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bot,
  CalendarClock,
  Check,
  Clapperboard,
  CreditCard,
  Image,
  Languages,
  Layers,
  LayoutTemplate,
  LineChart,
  MessageCircle,
  MonitorPlay,
  Music2,
  PenLine,
  Play,
  Send,
  Sparkles,
  Subtitles,
  Wand2,
  Youtube,
  Zap,
} from 'lucide-react'
import { Logo, PlatformIcon } from '../components/Brand'
import { MARKETING_PLANS, inr } from '../lib/plans'

const TOOLS = [
  { icon: PenLine, title: 'Post composer', text: 'Write once, preview per platform, publish everywhere.', tone: 'y' },
  { icon: CalendarClock, title: 'Smart scheduler', text: 'Queue posts for the perfect day and time.', tone: 'b' },
  { icon: Youtube, title: 'YouTube uploader', text: 'Send long videos and Shorts without opening Studio.', tone: 'r' },
  { icon: Image, title: 'Instagram publisher', text: 'Feed posts, carousels and reels from one screen.', tone: 'p' },
  { icon: Layers, title: 'Media library', text: 'Keep images and videos attached to every post.', tone: 'g' },
  { icon: LineChart, title: 'Simple analytics', text: 'See what went out, what is queued and what failed.', tone: 'o' },
]

const CREATIVE = [
  {
    icon: Languages,
    title: '10 languages, 8 AI voices',
    text: 'Hinglish, Hindi, English, Spanish, Arabic, Japanese and more — pick the voice that fits your channel.',
    tone: 'y',
  },
  {
    icon: LayoutTemplate,
    title: '5 templates, 3 formats',
    text: 'Bold, clean, cinema, neon and paper looks in 9:16, 1:1 or 16:9. Every scene is composed for you.',
    tone: 'b',
  },
  {
    icon: Music2,
    title: 'Music and transitions',
    text: 'Chill, cinematic, upbeat or dramatic beds with soft fades or hard cuts between scenes.',
    tone: 'p',
  },
  {
    icon: Subtitles,
    title: 'Captions that fit',
    text: 'Auto-sized captions with bold, minimal, highlight or no-caption styles. Optional watermark on every frame.',
    tone: 'g',
  },
]

function PlanCard({ plan, annual }) {
  const price = annual ? plan.annual : plan.price
  return (
    <article className={`pricing-card ${plan.id}`}>
      {plan.badge && <span className="pricing-ribbon">{plan.badge}</span>}
      <div className="pricing-card-head">
        <span className="pricing-icon">
          {plan.id === 'studio' ? <Sparkles size={22} /> : plan.id === 'creator' ? <Zap size={22} /> : <CreditCard size={22} />}
        </span>
        <div>
          <h2>{plan.name}</h2>
          <p>{plan.tagline}</p>
        </div>
      </div>
      <div className="pricing-price">
        <b>{price ? inr(price) : 'Free'}</b>
        <span>{price ? (annual ? '/ year' : '/ month') : 'forever'}</span>
      </div>
      <p className="pricing-monthly">
        {annual && plan.price ? `${inr(Math.round(plan.annual / 12))}/mo · save ${inr(plan.price * 12 - plan.annual)}` : plan.price ? 'Cancel anytime' : 'No card needed'}
      </p>
      <ul className="pricing-features">
        {plan.features.map((feature) => (
          <li key={feature}>
            <Check size={15} /> {feature}
          </li>
        ))}
      </ul>
      <Link to="/register" className={`btn wide ${plan.id === 'creator' ? '' : 'ghost'}`}>
        {plan.id === 'free' ? 'Start free' : `Choose ${plan.name}`} <ArrowRight size={16} />
      </Link>
    </article>
  )
}

export default function Landing() {
  const [annual, setAnnual] = useState(false)

  return (
    <div className="landing">
      <header className="lp-nav">
        <div className="container lp-nav-in">
          <Link to="/" className="lp-brand">
            <Logo size={42} />
          </Link>
          <nav className="lp-links">
            <a href="#autopilot">Auto Pilot</a>
            <a href="#features">Features</a>
            <a href="#tools">Tools</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="lp-nav-actions">
            <Link to="/login" className="btn ghost small">
              Log in
            </Link>
            <Link to="/register" className="btn small">
              Start free <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero container">
          <div className="lp-hero-copy">
            <span className="eyebrow">
              <Bot size={14} /> AI video studio + Auto Pilot
            </span>
            <h1>
              One idea.
              <br />
              A finished video, <span className="marker">everywhere.</span>
            </h1>
            <p className="lead">
              PostPilot writes the script, finds real trending visuals, records a multilingual voice, adds
              music and captions, renders a short — then publishes to every platform you choose, on schedule.
            </p>
            <div className="lp-hero-cta">
              <Link to="/register" className="btn big">
                Make 5 free videos <ArrowRight size={18} />
              </Link>
              <a href="#autopilot" className="btn ghost big">
                <Play size={16} /> See Auto Pilot
              </a>
            </div>
            <ul className="lp-checks">
              <li>
                <Check size={16} /> 5 AI videos free every month
              </li>
              <li>
                <Check size={16} /> Auto Pilot on paid plans
              </li>
              <li>
                <Check size={16} /> No card needed
              </li>
            </ul>
            <div className="lp-platforms">
              {['youtube', 'instagram', 'facebook', 'x', 'telegram'].map((p, i) => (
                <span key={p} className="lp-pf" style={{ '--i': i }}>
                  <PlatformIcon platform={p} size={44} />
                </span>
              ))}
              <span className="lp-pf-more">one run, five platforms</span>
            </div>
          </div>

          <div className="lp-hero-art">
            <div className="hero-float hero-float-a">
              <span className="hf-ico good">
                <Check size={16} />
              </span>
              <div>
                <b>Published</b>
                <span>YouTube + Reels + Shorts</span>
              </div>
            </div>
            <div className="hero-float hero-float-b">
              <span className="hf-ico y">
                <Bot size={16} />
              </span>
              <div>
                <b>Auto Pilot on</b>
                <span>Tomorrow, 9:00 AM</span>
              </div>
            </div>

            <div className="mockcard">
              <div className="mockcard-head">
                <span className="logo-3d tiny">
                  <Logo size={30} wordmark={false} />
                </span>
                <b>New AI short</b>
                <span className="mockcard-free">Hinglish</span>
              </div>
              <div className="mockcard-field">
                <span className="mockcard-label">Prompt</span>
                <p>
                  Make a 30 second video about the biggest AI tool launch this week. <b>#tech</b>
                </p>
              </div>
              <div className="mockcard-media">
                <div className="mockcard-thumb">
                  <span>▶</span>
                </div>
                <div className="mockcard-thumb small">
                  <span>◉</span>
                </div>
                <div className="mockcard-add">+</div>
              </div>
              <div className="mockcard-pfs">
                {['youtube', 'instagram', 'facebook', 'x', 'telegram'].map((p) => (
                  <span key={p} className="mockpfs on">
                    <PlatformIcon platform={p} size={26} />
                    <Check size={10} />
                  </span>
                ))}
              </div>
              <div className="mockcard-row">
                <span className="mockcard-when">
                  <Wand2 size={14} /> Script + voice + visuals
                </span>
                <span className="btn small no-hover">Render video</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-stats container">
          {[
            ['10', 'languages and voices ready'],
            ['5', 'video templates'],
            ['100', 'AI videos on Studio'],
            ['5', 'platforms from one run'],
          ].map(([n, t]) => (
            <div key={t} className="lp-stat">
              <b>{n}</b>
              <span>{t}</span>
            </div>
          ))}
        </section>

        <section id="autopilot" className="container lp-section lp-autopilot">
          <div className="section-head">
            <span className="eyebrow">
              <Bot size={14} /> Auto Pilot
            </span>
            <h2>From one line to a published video</h2>
            <p>
              The agent reads trending topics, writes the script, finds real photos, records the voice and
              renders a short in the background. Turn it on once and it keeps posting.
            </p>
          </div>

          <div className="lp-autopilot-grid">
            <div className="lp-flow">
              {[
                ['01', 'Pick a topic', 'Use the library, your niche, or one line of instruction.'],
                ['02', 'The agent builds it', 'Script, real trending visuals, AI voice, captions, music and transitions.'],
                ['03', 'Review or skip', 'Watch a preview first, or let Auto Pilot publish without asking.'],
                ['04', 'Everywhere at once', 'YouTube, Instagram, Facebook, X and Telegram in a single run.'],
              ].map(([n, t, d]) => (
                <div key={n} className="lp-flow-step">
                  <span>{n}</span>
                  <div>
                    <b>{t}</b>
                    <p>{d}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="creative-grid">
              {CREATIVE.map((item) => (
                <article key={item.title} className={`creative-card ${item.tone}`}>
                  <span className="creative-icon">
                    <item.icon size={20} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="container lp-section">
          <div className="section-head">
            <span className="eyebrow">
              <Zap size={14} /> Grow, learn, earn
            </span>
            <h2>Everything you need to keep posting</h2>
            <p>One dashboard for writing, generating videos, scheduling, uploading and checking what happened.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card big y">
              <span className="feature-icon">
                <Send size={24} />
              </span>
              <h3>Post everywhere from one screen</h3>
              <p>
                Pick your platforms, write one caption and hit publish. We handle the per-platform details so
                you can get back to creating.
              </p>
              <div className="feature-row">
                {['youtube', 'instagram', 'facebook', 'x', 'telegram'].map((p) => (
                  <PlatformIcon key={p} platform={p} size={34} />
                ))}
              </div>
              <Link to="/register" className="feature-link">
                Try the composer <ArrowRight size={15} />
              </Link>
            </article>
            <article className="feature-card b">
              <span className="feature-icon">
                <CalendarClock size={24} />
              </span>
              <h3>Schedule while you sleep</h3>
              <p>Build a queue, pick a time and let the scheduler publish for you.</p>
              <div className="mini-cal">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                  <span key={i} className={i === 3 ? 'on' : ''}>
                    {d}
                  </span>
                ))}
              </div>
            </article>
            <article className="feature-card p">
              <span className="feature-icon">
                <Clapperboard size={24} />
              </span>
              <h3>Videos that actually go out</h3>
              <p>Generate a short, publish it to YouTube and turn it into an Instagram reel in the same run.</p>
              <div className="mini-video">
                <span className="mini-play">
                  <Play size={18} fill="currentColor" />
                </span>
                <div className="mini-video-lines">
                  <i />
                  <i />
                </div>
              </div>
            </article>
            <article className="feature-card g">
              <span className="feature-icon">
                <MessageCircle size={24} />
              </span>
              <h3>Know what is going on</h3>
              <p>Every attempt is logged. If a platform rejects a post, you see exactly why and can retry.</p>
              <div className="mini-log">
                <span className="ok">✓</span> YouTube · published
                <br />
                <span className="wait">●</span> Instagram · processing
              </div>
            </article>
          </div>
        </section>

        <section id="tools" className="container lp-section">
          <div className="section-head">
            <span className="eyebrow">
              <Wand2 size={14} /> The toolkit
            </span>
            <h2>Small tools, one workspace</h2>
            <p>Start with the essentials. Every plan unlocks the full studio.</p>
          </div>
          <div className="tools-grid">
            {TOOLS.map((tool) => (
              <article key={tool.title} className={`tool-card ${tool.tone}`}>
                <span className="tool-icon">
                  <tool.icon size={22} />
                </span>
                <div>
                  <h3>{tool.title}</h3>
                  <p>{tool.text}</p>
                </div>
                <span className="tool-state">Ready</span>
              </article>
            ))}
          </div>
        </section>

        <section id="pricing" className="container lp-section lp-pricing">
          <div className="section-head">
            <span className="eyebrow">
              <CreditCard size={14} /> Simple pricing
            </span>
            <h2>Start free. Upgrade when you need Auto Pilot.</h2>
            <p>Every plan includes the full studio: AI videos, real visuals, all templates and multi-platform publishing.</p>
          </div>

          <div className="pricing-toggle">
            <button className={!annual ? 'on' : ''} onClick={() => setAnnual(false)}>
              Monthly
            </button>
            <button className={annual ? 'on' : ''} onClick={() => setAnnual(true)}>
              Yearly <span>2 months free</span>
            </button>
          </div>

          <div className="pricing-grid">
            {MARKETING_PLANS.map((plan) => (
              <PlanCard key={plan.id} plan={plan} annual={annual} />
            ))}
          </div>
          <p className="pricing-footnote">
            <MonitorPlay size={14} /> Auto Pilot is included on Creator and Studio. Cancel anytime.
          </p>
        </section>

        <section id="how" className="container lp-section how">
          <div className="section-head">
            <span className="eyebrow">
              <Zap size={14} /> Four steps
            </span>
            <h2>From idea to published in minutes</h2>
          </div>
          <div className="steps">
            {[
              ['01', 'Make an account', 'One free login opens the AI studio, composer, calendar and accounts page.'],
              ['02', 'Connect a channel', 'Add YouTube, Instagram, Facebook, X or Telegram with the official login flow.'],
              ['03', 'Give one instruction', 'Type an idea or pick from the topic library. The agent writes and renders the rest.'],
              ['04', 'Publish or let Auto Pilot', 'Review the preview, or let the agent post at the best time on its own.'],
            ].map(([n, t, d]) => (
              <article key={n} className="step">
                <span className="step-n">{n}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="container lp-cta">
          <div className="lp-cta-in">
            <div>
              <h2>Your next video is already written.</h2>
              <p>Sign up free, connect a channel and publish your first AI short today.</p>
            </div>
            <div className="lp-cta-actions">
              <Link to="/register" className="btn big">
                Start free <ArrowRight size={18} />
              </Link>
              <Link to="/login" className="btn ghost big">
                Log in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="container lp-footer-in">
          <div>
            <Logo size={38} />
            <p>An AI video studio with Auto Pilot publishing built in.</p>
          </div>
          <div className="lp-footer-links">
            <div>
              <b>Product</b>
              <a href="#autopilot">Auto Pilot</a>
              <a href="#features">Features</a>
              <a href="#pricing">Pricing</a>
            </div>
            <div>
              <b>Account</b>
              <Link to="/login">Log in</Link>
              <Link to="/register">Create account</Link>
            </div>
            <div>
              <b>Platforms</b>
              <a href="#features">YouTube</a>
              <a href="#features">Instagram</a>
              <a href="#features">Facebook, X, Telegram</a>
            </div>
          </div>
        </div>
        <div className="container lp-footer-bottom">
          <span>© {new Date().getFullYear()} PostPilot.</span>
          <span>Built with PocketBase.</span>
        </div>
      </footer>
    </div>
  )
}
