export function Logo({ size = 38, wordmark = true, className = '' }) {
  return (
    <span className={`brand-lockup ${className}`}>
      <span className="logo-3d" style={{ width: size, height: size }} aria-hidden="true">
        <svg viewBox="0 0 64 64">
          <defs>
            <linearGradient id="logo-y" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe46e" />
              <stop offset=".55" stopColor="#ffd21f" />
              <stop offset="1" stopColor="#ffc400" />
            </linearGradient>
          </defs>
          <rect x="3" y="3" width="58" height="58" rx="18" fill="url(#logo-y)" stroke="#c79400" strokeWidth="2" />
          <path d="M17 33 47 18l-8 28-6.5-9.5L17 33Z" fill="#1f1b12" />
          <path d="m32.5 36.5 6.5-9.8" stroke="#ffd21f" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </span>
      {wordmark && (
        <span className="brand-word">
          Post<b>Pilot</b>
        </span>
      )}
    </span>
  )
}

export function Avatar({ name = '', email = '', src = '', size = 34 }) {
  const source = name || email || 'C'
  const initials = source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  if (src) {
    return <img className="avatar" src={src} alt="" style={{ width: size, height: size, borderRadius: 12 }} />
  }
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {initials}
    </span>
  )
}

export function PlatformIcon({ platform, size = 20, className = '' }) {
  const color = {
    youtube: '#ff0033',
    instagram: '#e1306c',
    facebook: '#1877f2',
    x: '#111111',
    telegram: '#2aabee',
  }[platform]

  return (
    <span className={`pf ${className}`} style={{ '--c': color, width: size, height: size }} title={platform}>
      {platform === 'youtube' && (
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}>
          <rect x="2.4" y="5.6" width="19.2" height="12.8" rx="3.6" fill="#fff" />
          <path d="M10.2 9.1v5.8l5-2.9z" fill="#ff0033" />
        </svg>
      )}
      {platform === 'instagram' && (
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="#fff" strokeWidth="2">
          <rect x="4" y="4" width="16" height="16" rx="5" />
          <circle cx="12" cy="12" r="3.6" />
          <circle cx="16.9" cy="7.1" r="0.7" fill="#fff" stroke="none" />
        </svg>
      )}
      {platform === 'facebook' && (
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}>
          <path
            fill="#fff"
            d="M13.6 21v-7.1h2.4l.4-2.8h-2.8V9.3c0-.8.3-1.4 1.4-1.4h1.5V5.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2H8.2v2.8h2.4V21z"
          />
        </svg>
      )}
      {platform === 'x' && (
        <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}>
          <path fill="#fff" d="M5 5h3.6l10.4 14h-3.6z" />
          <path stroke="#fff" strokeWidth="1.7" strokeLinecap="round" d="M18.2 5.2 13 11M11 13l-5.2 5.8" />
        </svg>
      )}
      {platform === 'telegram' && (
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}>
          <path
            fill="#fff"
            d="M3.8 11.4 19.6 5.2c.7-.3 1.4.2 1.2 1.1l-2.7 12.6c-.2.9-.8 1.1-1.5.7l-4-3-2 1.9c-.2.2-.4.4-.8.4l.3-4.1 7.4-6.7c.3-.3-.1-.4-.5-.2l-9.1 5.8-3.9-1.2c-.9-.3-.9-.9.2-1.3z"
          />
        </svg>
      )}
    </span>
  )
}
