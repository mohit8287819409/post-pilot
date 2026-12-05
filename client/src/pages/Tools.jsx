import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Image,
  Layers,
  LineChart,
  MessageCircle,
  PenLine,
  Scissors,
  Sparkles,
  Type,
  Wand2,
  Youtube,
} from 'lucide-react'
import { Badge } from '../components/UI'

const LIVE = [
  {
    icon: PenLine,
    title: 'Post composer',
    text: 'Caption, title, media, preview and multi-platform selection in one screen.',
    to: '/app/compose',
    tone: 'y',
  },
  {
    icon: CalendarClock,
    title: 'Scheduler + calendar',
    text: 'Queue posts for a specific date and see a month at a glance.',
    to: '/app/calendar',
    tone: 'b',
  },
  {
    icon: Youtube,
    title: 'YouTube uploader',
    text: 'Upload MP4/MOV videos straight to a channel with the YouTube Data API.',
    to: '/app/accounts',
    tone: 'r',
  },
  {
    icon: Image,
    title: 'Instagram publisher',
    text: 'Feed images, carousels and reels via the Instagram Graph API.',
    to: '/app/accounts',
    tone: 'p',
  },
  {
    icon: Layers,
    title: 'Media attachments',
    text: 'Up to 10 images or videos per post, stored in PocketBase.',
    to: '/app/compose',
    tone: 'g',
  },
  {
    icon: LineChart,
    title: 'Activity + history',
    text: 'See what published, what failed and which destination caused it.',
    to: '/app/posts',
    tone: 'o',
  },
]

const SOON = [
  {
    icon: Scissors,
    title: 'Shorts maker',
    text: 'Cut one long video into vertical clips.',
    to: '/app/tools/shorts',
  },
  {
    icon: Type,
    title: 'AI captions',
    text: 'Generate hooks and hashtags from a topic.',
    to: '/app/tools/captions',
  },
  {
    icon: Clapperboard,
    title: 'Carousel maker',
    text: 'Turn a set of images into a swipe post.',
    to: '/app/tools/carousel',
  },
  {
    icon: MessageCircle,
    title: 'Creator community',
    text: 'Ask questions and share what works.',
    to: '/app/tools/community',
  },
  {
    icon: Sparkles,
    title: 'Best-time suggestions',
    text: 'Post when your audience is awake.',
    to: '/app/tools/best-time',
  },
  {
    icon: Wand2,
    title: 'More platforms',
    text: 'Facebook Pages, X and Telegram.',
    to: '/app/accounts',
  },
]

export default function Tools() {
  return (
    <div className="tools-page">
      <div className="page-head">
        <div>
          <h1>Tools</h1>
          <p>Everything currently working inside your workspace.</p>
        </div>
        <Link to="/app/compose" className="btn">
          Create post <ArrowRight size={17} />
        </Link>
      </div>

      <div className="tool-list">
        {LIVE.map((tool) => (
          <Link key={tool.title} to={tool.to} className={`tool-card live ${tool.tone}`}>
            <span className="tool-icon">
              <tool.icon size={23} />
            </span>
            <div>
              <h3>{tool.title}</h3>
              <p>{tool.text}</p>
            </div>
            <span className="tool-state on">
              <CheckCircle2 size={14} /> Live
            </span>
          </Link>
        ))}
      </div>

      <div className="section-divider">
        <h2>Creator toolkit</h2>
        <Badge tone="good">Available now</Badge>
      </div>

      <div className="tool-list soon">
        {SOON.map((tool) => (
          <Link key={tool.title} to={tool.to} className="tool-card live g">
            <span className="tool-icon">
              <tool.icon size={22} />
            </span>
            <div>
              <h3>{tool.title}</h3>
              <p>{tool.text}</p>
            </div>
            <span className="tool-state on">
              <CheckCircle2 size={14} /> Live
            </span>
          </Link>
        ))}
      </div>

      <div className="card tools-note">
        <div>
          <span className="card-kicker">Built to grow</span>
          <h2>Want another platform?</h2>
          <p>
            The publishing layer is adapter-based. Adding a new platform means adding one adapter file and
            one OAuth route — the composer, scheduler and queue stay the same.
          </p>
        </div>
        <Link to="/app/accounts" className="btn ghost">
          See connected accounts
        </Link>
      </div>
    </div>
  )
}
