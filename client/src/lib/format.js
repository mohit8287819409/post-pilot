export const PLATFORM_META = {
  youtube: { label: 'YouTube', short: 'YouTube', color: '#ff0033' },
  instagram: { label: 'Instagram', short: 'Instagram', color: '#e1306c' },
  facebook: { label: 'Facebook Page', short: 'Facebook', color: '#1877f2' },
  x: { label: 'X (Twitter)', short: 'X', color: '#111111' },
  telegram: { label: 'Telegram', short: 'Telegram', color: '#2aabee' },
}

export const STATUS_META = {
  draft: { label: 'Draft', tone: 'muted' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  publishing: { label: 'Publishing', tone: 'warn' },
  published: { label: 'Published', tone: 'good' },
  partial: { label: 'Partial', tone: 'warn' },
  failed: { label: 'Failed', tone: 'bad' },
  pending: { label: 'Pending', tone: 'muted' },
}

export function formatNumber(n) {
  if (n === undefined || n === null) return '0'
  return new Intl.NumberFormat('en-IN').format(n)
}

export function formatDate(value, opts = {}) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    ...opts,
  })
}

export function formatTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(value) {
  if (!value) return '—'
  return `${formatDate(value)} · ${formatTime(value)}`
}

export function relativeTime(value) {
  if (!value) return ''
  const d = new Date(value).getTime()
  const diff = Date.now() - d
  const abs = Math.abs(diff)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (abs < minute) return 'just now'
  if (abs < hour) return `${Math.round(abs / minute)}m ${diff > 0 ? 'ago' : 'from now'}`
  if (abs < day) return `${Math.round(abs / hour)}h ${diff > 0 ? 'ago' : 'from now'}`
  if (abs < 7 * day) return `${Math.round(abs / day)}d ${diff > 0 ? 'ago' : 'from now'}`
  return formatDate(value)
}

export function truncate(text, length = 140) {
  if (!text) return ''
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
}

export function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function fileKind(name = '') {
  if (/\.(mp4|mov|webm|mkv|m4v)$/i.test(name)) return 'video'
  if (/\.(jpe?g|png|webp|gif)$/i.test(name)) return 'image'
  return 'file'
}

export function prettyBytes(bytes = 0) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`
}

export function toLocalInputValue(date) {
  const d = new Date(date)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function defaultScheduleValue() {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  return toLocalInputValue(d)
}
