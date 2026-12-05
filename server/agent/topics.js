export const TOPIC_LIBRARY = [
  {
    id: 'tech',
    label: 'Tech and AI',
    ideas: [
      '5 AI tools that save creators hours every week',
      'Biggest smartphone launch this month explained',
      'Is the new AI video model actually worth it',
      'Hidden settings in your phone that feel illegal',
      'Best budget laptop for students right now',
      'The truth about AI job replacement',
    ],
  },
  {
    id: 'movies',
    label: 'Movies and OTT',
    ideas: [
      'Latest blockbuster trailer breakdown you missed',
      '5 upcoming movies everyone will talk about',
      'The best OTT release this week',
      'Hidden details in the newest superhero trailer',
      'Why this movie broke the box office',
      'Best thriller series to binge this weekend',
    ],
  },
  {
    id: 'cricket',
    label: 'Cricket',
    ideas: [
      'The turning point everyone missed in the last match',
      '5 young cricketers who will rule the next decade',
      'Biggest trade move before the next season',
      'Why this batting technique is so hard to stop',
      'The most underrated player in world cricket',
      'What happened in the final over explained',
    ],
  },
  {
    id: 'money',
    label: 'Money and business',
    ideas: [
      '5 money habits that quietly build wealth',
      'How this startup made millions from one idea',
      'The simplest investing rule for beginners',
      'Side hustles that actually work in 2026',
      'Why your salary feels smaller every year',
      'The business model behind the biggest app on your phone',
    ],
  },
  {
    id: 'motivation',
    label: 'Motivation',
    ideas: [
      'The 5 minute rule that fixes a bad day',
      'Why consistency beats talent every time',
      'The one habit that changed my focus',
      'How to stop overthinking before it starts',
      'What successful people do before 9 AM',
      'The hardest lesson nobody teaches you',
    ],
  },
  {
    id: 'gaming',
    label: 'Gaming',
    ideas: [
      'The biggest game update this week explained',
      '5 settings every gamer should change',
      'This new game is breaking the internet',
      'Hidden mechanics the game never tells you',
      'Best low-end games that still look amazing',
      'Why this boss fight became legendary',
    ],
  },
  {
    id: 'health',
    label: 'Health and fitness',
    ideas: [
      '5 morning habits that boost your energy',
      'The truth about protein myths',
      'A 10 minute workout that actually works',
      'Why you feel tired even after 8 hours of sleep',
      'The simplest way to fix your posture',
      'What happens to your body when you walk daily',
    ],
  },
  {
    id: 'creator',
    label: 'Creator growth',
    ideas: [
      '5 reasons your videos stop getting views',
      'The hook formula every viral short uses',
      'How to post consistently without burning out',
      'The best time to post this week',
      'How to turn one video into five posts',
      'The editing trick that keeps viewers watching',
    ],
  },
  {
    id: 'comedy',
    label: 'Comedy and trends',
    ideas: [
      'The meme everyone is using this week',
      'Funniest moments the internet cannot stop sharing',
      'A relatable take on office life',
      'The trend that makes no sense but works',
      'When family members discover AI',
      'Expectation vs reality of a productive day',
    ],
  },
  {
    id: 'world',
    label: 'World and explainers',
    ideas: [
      'The news story everyone is getting wrong',
      'What this new policy means for you',
      'How one decision changed an entire country',
      'The biggest scientific discovery this week',
      'Why prices are changing around the world',
      'The history behind today’s biggest headline',
    ],
  },
]

function seededPick(list, seed) {
  if (!list.length) return null
  return list[Math.abs(seed) % list.length]
}

function daySeed(value = '') {
  const text = `${new Date().toISOString().slice(0, 10)}:${value}`
  let hash = 0
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0
  return hash
}

export function suggestedTopics({ niche = '', region = 'IN' } = {}) {
  const cleanNiche = String(niche || '').trim()
  const suggestions = []
  if (cleanNiche) {
    suggestions.push(
      `The biggest ${cleanNiche} update this week`,
      `5 ${cleanNiche} mistakes beginners keep making`,
      `One ${cleanNiche} trick that changes everything`,
      `What nobody tells you about ${cleanNiche}`,
      `${cleanNiche} trends to watch right now`,
    )
  }
  suggestions.push(
    `Top trending topic in ${region || 'India'} today`,
    'The story everyone is talking about this week',
    'A 30 second explainer on the biggest headline',
  )
  return Array.from(new Set(suggestions)).slice(0, 8)
}

export function topicCategory(id) {
  return TOPIC_LIBRARY.find((category) => category.id === id) || null
}

export function topicForCategory(id, { niche = '', seed = '' } = {}) {
  const category = topicCategory(id)
  if (!category) return ''
  return seededPick(category.ideas, daySeed(`${id}:${niche}:${seed}`)) || ''
}
