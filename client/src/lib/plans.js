export const MARKETING_PLANS = [
  {
    id: 'free',
    name: 'Starter',
    price: 0,
    annual: 0,
    tagline: 'Try the full studio before you pay.',
    features: [
      '5 AI videos every month',
      'Manual runs and previews',
      'Real trending visuals',
      'Voice, music and caption controls',
      'Publish to connected platforms',
    ],
  },
  {
    id: 'creator',
    name: 'Creator',
    price: 499,
    annual: 4990,
    tagline: 'For creators posting every week.',
    badge: 'Most popular',
    features: [
      '30 AI videos every month',
      'Auto Pilot publishing',
      'Up to 2 videos per day',
      'Background music and transitions',
      'Multi-platform auto posting',
      'All voices and languages',
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    price: 1299,
    annual: 12990,
    tagline: 'For channels that publish every day.',
    badge: 'Best for channels',
    features: [
      '100 AI videos every month',
      'Auto Pilot publishing',
      'Up to 5 videos per day',
      'Every template and voice',
      'Priority rendering',
      'Multi-platform auto posting',
    ],
  },
]

export function inr(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`
}
