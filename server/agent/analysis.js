import { accessToken } from '../adapters/youtube.js'

const API = 'https://www.googleapis.com/youtube/v3'

async function yt(path, token, params = {}) {
  const query = new URLSearchParams({ ...params, key: '' })
  query.delete('key')
  const res = await fetch(`${API}/${path}?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error?.message || `YouTube API error (${res.status})`)
  }
  return data
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'for', 'with', 'about', 'from', 'your', 'you', 'my', 'our',
  'their', 'this', 'that', 'these', 'those', 'how', 'why', 'what', 'when', 'where', 'who', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'to', 'of', 'in', 'on', 'at', 'by', 'as', 'it', 'its', 'can',
  'will', 'just', 'more', 'most', 'some', 'any', 'all', 'not', 'has', 'have', 'had', 'do', 'does',
  'new', 'official', 'video', 'full', 'song', 'part', 'episode', 'officialvideo', 'official',
])

export function extractKeywords(text, limit = 20) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
  const counts = new Map()
  for (const word of words) counts.set(word, (counts.get(word) || 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, limit)
}

export async function getChannel(account) {
  const token = await accessToken(account)
  const data = await yt('channels', token, {
    part: 'snippet,statistics,contentDetails',
    id: account.external_id,
  })
  const item = data.items?.[0]
  if (!item) throw new Error('Could not read the YouTube channel')
  return {
    token,
    channel: {
      id: item.id,
      title: item.snippet?.title || account.account_name,
      description: item.snippet?.description || '',
      subscribers: Number(item.statistics?.subscriberCount || 0),
      views: Number(item.statistics?.viewCount || 0),
      videos: Number(item.statistics?.videoCount || 0),
      uploadsPlaylist: item.contentDetails?.relatedPlaylists?.uploads || '',
      keywords: extractKeywords(`${item.snippet?.title} ${item.snippet?.description}`),
    },
  }
}

export async function getRecentVideos(account, channel, limit = 20) {
  const token = await accessToken(account)
  if (!channel.uploadsPlaylist) return []
  const items = await yt('playlistItems', token, {
    part: 'snippet',
    playlistId: channel.uploadsPlaylist,
    maxResults: Math.min(50, limit),
  })
  const ids = (items.items || []).map((i) => i.snippet?.resourceId?.videoId).filter(Boolean)
  if (!ids.length) return []

  const details = await yt('videos', token, {
    part: 'snippet,statistics,contentDetails',
    id: ids.join(','),
  })

  return (details.items || []).map((video) => ({
    id: video.id,
    title: video.snippet?.title || '',
    description: video.snippet?.description || '',
    publishedAt: video.snippet?.publishedAt || '',
    tags: video.snippet?.tags || [],
    views: Number(video.statistics?.viewCount || 0),
    likes: Number(video.statistics?.likeCount || 0),
    comments: Number(video.statistics?.commentCount || 0),
    duration: video.contentDetails?.duration || '',
    keywords: extractKeywords(`${video.snippet?.title} ${(video.snippet?.tags || []).join(' ')}`),
  }))
}

export async function getTrending(account, { region = 'IN', niche = '', limit = 25 } = {}) {
  const token = await accessToken(account)
  const popular = await yt('videos', token, {
    part: 'snippet,statistics',
    chart: 'mostPopular',
    regionCode: region,
    maxResults: Math.min(50, limit),
  })

  const since = new Date(Date.now() - 21 * 86400000).toISOString()
  const search = await yt('search', token, {
    part: 'snippet',
    type: 'video',
    order: 'viewCount',
    publishedAfter: since,
    maxResults: Math.min(50, limit),
    q: niche || 'trending',
    regionCode: region,
  })

  const map = new Map()
  for (const item of popular.items || []) {
    map.set(item.id, {
      id: item.id,
      title: item.snippet?.title || '',
      channel: item.snippet?.channelTitle || '',
      views: Number(item.statistics?.viewCount || 0),
      likes: Number(item.statistics?.likeCount || 0),
      publishedAt: item.snippet?.publishedAt || '',
      tags: item.snippet?.tags || [],
      source: 'popular',
    })
  }
  for (const item of search.items || []) {
    if (map.has(item.id?.videoId)) continue
    map.set(item.id?.videoId, {
      id: item.id?.videoId,
      title: item.snippet?.title || '',
      channel: item.snippet?.channelTitle || '',
      views: 0,
      likes: 0,
      publishedAt: item.snippet?.publishedAt || '',
      tags: item.snippet?.tags || [],
      source: 'rising',
    })
  }

  const nicheWords = extractKeywords(niche, 12)
  const videos = [...map.values()].filter((v) => v.title)
  const scored = videos
    .map((video) => {
      const words = extractKeywords(`${video.title} ${(video.tags || []).join(' ')}`, 30)
      const overlap = nicheWords.filter((w) => words.includes(w)).length
      const freshness = video.publishedAt
        ? Math.max(0, 1 - (Date.now() - new Date(video.publishedAt).getTime()) / (30 * 86400000))
        : 0.5
      const velocity = video.source === 'rising' ? 1.4 : 1
      return { ...video, keywords: words, score: Number((overlap * 2 + freshness * 3 + velocity).toFixed(2)) }
    })
    .sort((a, b) => b.score - a.score)

  return scored.slice(0, limit)
}

export function clusterTopics(videos, limit = 8) {
  const counts = new Map()
  for (const video of videos) {
    for (const word of video.keywords || []) {
      if (!counts.has(word)) counts.set(word, { word, score: 0, samples: [] })
      const entry = counts.get(word)
      entry.score += 1 + (video.score || 0) * 0.25
      if (entry.samples.length < 3) entry.samples.push(video.title)
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => ({
      topic: entry.word,
      score: Number(entry.score.toFixed(2)),
      examples: entry.samples,
    }))
}

export function performanceByHour(videos, timezone = 'UTC') {
  const hits = new Map()
  for (const video of videos) {
    if (!video.publishedAt) continue
    const date = new Date(video.publishedAt)
    if (Number.isNaN(date.getTime())) continue
    let hour
    try {
      hour = Number(
        new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: '2-digit', hour12: false }).format(date),
      )
    } catch {
      hour = date.getUTCHours()
    }
    const entry = hits.get(hour) || { hour, posts: 0, views: 0, likes: 0 }
    entry.posts++
    entry.views += video.views || 0
    entry.likes += video.likes || 0
    hits.set(hour, entry)
  }
  return [...hits.values()]
    .map((entry) => ({
      ...entry,
      avgViews: entry.posts ? Math.round(entry.views / entry.posts) : 0,
    }))
    .sort((a, b) => b.avgViews - a.avgViews)
}

export async function getComments(account, videoId, limit = 20) {
  const token = await accessToken(account)
  try {
    const data = await yt('commentThreads', token, {
      part: 'snippet',
      videoId,
      maxResults: Math.min(100, limit),
      textFormat: 'plainText',
      order: 'relevance',
    })
    return (data.items || []).map((item) => item.snippet?.topLevelComment?.snippet?.text || '')
  } catch {
    return []
  }
}
