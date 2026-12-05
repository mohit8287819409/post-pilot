const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Baseline engagement windows (hour in the user's local timezone) per platform.
const BASELINE = {
  youtube: [9, 11, 12, 15, 17, 18, 20, 21],
  instagram: [8, 11, 12, 13, 18, 19, 20, 21],
  facebook: [9, 12, 13, 15, 18, 20],
  x: [8, 9, 12, 13, 17, 18, 21],
  telegram: [8, 9, 12, 13, 19, 20, 21],
}

function localParts(date, timezone) {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      weekday: 'short',
    })
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]))
    const hour = Number(parts.hour === '24' ? '0' : parts.hour)
    return { hour, weekday: parts.weekday }
  } catch {
    return { hour: date.getUTCHours(), weekday: DAY_NAMES[date.getUTCDay()].slice(0, 3) }
  }
}

function weekdayIndex(label) {
  return DAY_NAMES.findIndex((d) => d.startsWith(label))
}

export function buildSuggestions({ posts = [], targets = [], timezone = 'UTC', days = 7 }) {
  const published = posts.filter((p) => p.status === 'published' || p.status === 'partial')
  const platformByPost = new Map()
  for (const target of targets) {
    if (!platformByPost.has(target.post)) platformByPost.set(target.post, new Set())
    platformByPost.get(target.post).add(target.platform)
  }

  const hourHits = new Map()
  const dayHits = new Map()
  const platformHits = new Map()

  for (const post of published) {
    const when = new Date(post.published_at || post.created)
    if (Number.isNaN(when.getTime())) continue
    const { hour, weekday } = localParts(when, timezone)
    const day = weekdayIndex(weekday)
    hourHits.set(hour, (hourHits.get(hour) || 0) + 1)
    dayHits.set(day, (dayHits.get(day) || 0) + 1)
    for (const platform of platformByPost.get(post.id) || []) {
      platformHits.set(platform, (platformHits.get(platform) || 0) + 1)
    }
  }

  const platforms = [...platformHits.keys()]
  const activePlatform = platforms[0] || 'youtube'
  const baseline = BASELINE[activePlatform] || BASELINE.youtube

  const scoreHour = (hour) => {
    const observed = hourHits.get(hour) || 0
    const base = baseline.includes(hour) ? 1 : 0.25
    return observed * 2 + base
  }

  const now = new Date()
  const slots = []
  for (let dayOffset = 0; dayOffset < days; dayOffset++) {
    const day = new Date(now)
    day.setDate(day.getDate() + dayOffset)
    for (const hour of baseline) {
      const date = new Date(day)
      date.setHours(hour, 0, 0, 0)
      if (date.getTime() <= now.getTime() + 30 * 60 * 1000) continue
      const { weekday } = localParts(date, timezone)
      const dayIndex = weekdayIndex(weekday)
      const score =
        scoreHour(hour) + (dayHits.get(dayIndex) || 0) * 0.6 + (dayIndex === 0 || dayIndex === 6 ? 0.4 : 0)
      slots.push({
        iso: date.toISOString(),
        local: date.toLocaleString('en-US', {
          timeZone: timezone || 'UTC',
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        }),
        day: DAY_NAMES[dayIndex] || weekday,
        hour,
        score: Number(score.toFixed(2)),
      })
    }
  }

  slots.sort((a, b) => b.score - a.score || a.iso.localeCompare(b.iso))

  return {
    timezone: timezone || 'UTC',
    sampleSize: published.length,
    provider: published.length >= 3 ? 'your history' : 'generic benchmark',
    top: slots.slice(0, 6),
    bestHours: [...hourHits.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([hour, count]) => ({ hour, count })),
    platforms: Object.fromEntries(platformHits),
  }
}
