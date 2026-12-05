const HOOK_TEMPLATES = {
  energetic: [
    'Stop scrolling — {topic} changed everything for me.',
    'Nobody talks about this {topic} trick, so here it is free.',
    '3 minutes on {topic} and you will never guess what changed.',
    'POV: you finally understand {topic}.',
  ],
  friendly: [
    'Quick one for you today: {topic}.',
    'Sharing my {topic} routine in case it helps.',
    'A small {topic} win worth celebrating.',
    'If you are into {topic}, this one is for you.',
  ],
  professional: [
    'A practical breakdown of {topic}.',
    'What we learned about {topic} this week.',
    '{topic}: the framework I keep coming back to.',
    'Five things to know about {topic} before you start.',
  ],
  bold: [
    'Hot take: {topic} is not what you think it is.',
    'Everyone is getting {topic} wrong.',
    'This {topic} advice is costing you hours.',
    'Unpopular opinion about {topic}.',
  ],
}

const CTA_TEMPLATES = {
  youtube: ['Like and subscribe if this helped.', 'Drop a comment with your take.', 'Save this for later.'],
  instagram: ['Save this for later.', 'Tag someone who needs this.', 'Comment your favourite tip.'],
  facebook: ['Which point hit the hardest?', 'Share this with your team.'],
  x: ['What did I miss?', 'Reply with your experience.'],
  telegram: ['Share it with your group.', 'Reply in the comments.'],
}

const BASE_TAGS = [
  'contentcreator',
  'creatorlife',
  'viralvideo',
  'socialmedia',
  'contentstrategy',
  'reels',
  'shorts',
  'trending',
  'motivation',
  'tips',
]

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'for', 'with', 'about', 'from', 'your', 'you', 'my', 'our',
  'their', 'this', 'that', 'these', 'those', 'how', 'why', 'what', 'when', 'where', 'who', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'to', 'of', 'in', 'on', 'at', 'by', 'as', 'it', 'its', 'can',
  'will', 'just', 'more', 'most', 'some', 'any', 'all', 'not', 'has', 'have', 'had', 'do', 'does',
])

function keywords(topic, limit = 8) {
  const words = String(topic || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
  const counts = new Map()
  for (const word of words) counts.set(word, (counts.get(word) || 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, limit)
}

function slugTag(word) {
  return String(word).replace(/\s+/g, '').replace(/[^a-zA-Z0-9]/g, '')
}

function pick(list, seed) {
  if (!list.length) return ''
  const index = Math.abs([...String(seed)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % list.length
  return list[index]
}

function localGenerate({ topic, platform = 'youtube', tone = 'energetic', extra = '' }) {
  const cleanTopic = String(topic || '').trim() || 'content creation'
  const key = cleanTopic.toLowerCase()
  const hooks = (HOOK_TEMPLATES[tone] || HOOK_TEMPLATES.energetic).map((t) => t.replace('{topic}', cleanTopic))
  const words = keywords(cleanTopic)
  const tags = [
    ...new Set([
      ...words.map(slugTag).filter(Boolean),
      ...BASE_TAGS,
    ]),
  ].slice(0, 18)

  const bodyLines = [
    pick(hooks, key),
    '',
    extra?.trim()
      ? extra.trim()
      : `Here is the short version of ${cleanTopic}: the part that actually moves the needle is consistency, not volume.`,
    '',
    '• Start with one clear promise',
    '• Show the result before the process',
    '• Keep the hook under two seconds',
    '• End with a single next step',
  ]
  if (platform === 'youtube') {
    bodyLines.push('', 'Full breakdown is on the channel — tell me in the comments what to film next.')
  }

  return {
    provider: 'local',
    hooks,
    caption: bodyLines.join('\n'),
    hashtags: tags.map((t) => `#${t}`),
    cta: pick(CTA_TEMPLATES[platform] || CTA_TEMPLATES.youtube, key + platform),
    keywords: words,
  }
}

async function openaiGenerate({ topic, platform, tone, extra }) {
  const key = process.env.OPENAI_API_KEY
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.8,
      messages: [
        {
          role: 'system',
          content:
            'You are a social media copywriter. Reply with strict JSON only: {"hooks":[string x5],"caption":string,"hashtags":[string x12],"cta":string}. No markdown, no commentary.',
        },
        {
          role: 'user',
          content: `Topic: ${topic}\nPlatform: ${platform}\nTone: ${tone}\nExtra context: ${extra || 'none'}\nKeep the caption under 120 words and hashtags without the # symbol.`,
        },
      ],
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error?.message || 'OpenAI request failed')
  const text = data?.choices?.[0]?.message?.content || ''
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return {
    provider: 'openai',
    hooks: json.hooks || [],
    caption: json.caption || '',
    hashtags: (json.hashtags || []).map((t) => (String(t).startsWith('#') ? t : `#${t}`)),
    cta: json.cta || '',
    keywords: keywords(topic),
  }
}

async function geminiGenerate({ topic, platform, tone, extra }) {
  const key = process.env.GEMINI_API_KEY
  const models = [
    process.env.GEMINI_MODEL,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-flash-latest',
  ].filter(Boolean)

  let lastError = null
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Write ${platform} content about "${topic}". Tone: ${tone}. Extra: ${extra || 'none'}. Reply with strict JSON only: {"hooks":[string x5],"caption":string,"hashtags":[string x12],"cta":string}`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.8 },
        }),
      },
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      lastError = new Error(data?.error?.message || `Gemini request failed (${res.status})`)
      continue
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    let json
    try {
      json = JSON.parse(text)
    } catch {
      lastError = new Error('Gemini returned an unreadable response')
      continue
    }
    return {
      provider: 'gemini',
      model,
      hooks: json.hooks || [],
      caption: json.caption || '',
      hashtags: (json.hashtags || []).map((t) => (String(t).startsWith('#') ? t : `#${t}`)),
      cta: json.cta || '',
      keywords: keywords(topic),
    }
  }
  throw lastError || new Error('No Gemini model was available')
}

export async function generateCaptions(options) {
  if (process.env.OPENAI_API_KEY) {
    try {
      return await openaiGenerate(options)
    } catch (err) {
      console.error('[captions] OpenAI failed, using local generator:', err.message)
    }
  }
  if (process.env.GEMINI_API_KEY) {
    try {
      return await geminiGenerate(options)
    } catch (err) {
      console.error('[captions] Gemini failed, using local generator:', err.message)
    }
  }
  return localGenerate(options)
}

export function aiProviderInfo() {
  if (process.env.OPENAI_API_KEY) return { provider: 'openai', label: 'OpenAI' }
  if (process.env.GEMINI_API_KEY) return { provider: 'gemini', label: 'Gemini' }
  return { provider: 'local', label: 'Built-in generator' }
}
