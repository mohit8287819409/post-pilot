import { Link } from 'react-router-dom'
import { Check, Sparkles } from 'lucide-react'
import { Logo, PlatformIcon } from './Brand'

export function AuthLayout({ children, heading, sub, points = [] }) {
  return (
    <main className="auth">
      <section className="auth-hero">
        <Link to="/" className="auth-brand">
          <Logo size={48} />
        </Link>
        <span className="eyebrow">
          <Sparkles size={14} /> Free to use
        </span>
        <h1>
          Write one post.
          <br />
          Send it everywhere.
        </h1>
        <p>{sub || 'Connect your channels once, then post to all of them from one screen — now or later.'}</p>

        <div className="hero-tiles">
          {['youtube', 'instagram', 'facebook', 'x', 'telegram'].map((p) => (
            <span key={p} className="hero-tile">
              <PlatformIcon platform={p} size={54} />
            </span>
          ))}
        </div>

        <ul className="hero-list">
          {(points.length
            ? points
            : [
                'YouTube videos, Shorts and Instagram reels',
                'Pick a day and time — we publish for you',
                'Your tokens stay on your own server',
              ]
          ).map((point) => (
            <li key={point}>
              <span className="tick">
                <Check size={15} strokeWidth={3} />
              </span>
              {point}
            </li>
          ))}
        </ul>

        <div className="auth-quote">
          <div className="auth-quote-mark">“</div>
          <p>{heading || 'One calm dashboard instead of five open tabs.'}</p>
          <span>— the PostPilot idea</span>
        </div>
      </section>

      <section className="auth-side">
        <div className="auth-card">{children}</div>
        <p className="auth-legal">
          By continuing you agree to keep your own API credentials safe. This is your self-hosted
          workspace.
        </p>
      </section>
    </main>
  )
}
