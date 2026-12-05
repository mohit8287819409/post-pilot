export const LANGUAGES = [
  {
    id: 'hinglish',
    label: 'Hinglish',
    native: 'Hinglish',
    prompt: 'natural Hinglish (Hindi + English mixed, written in Roman script)',
    sample: 'Aaj ka topic bahut interesting hai…',
  },
  { id: 'english', label: 'English', native: 'English', prompt: 'natural conversational English' },
  { id: 'hindi', label: 'Hindi', native: 'हिन्दी', prompt: 'natural Hindi written in Devanagari script' },
  { id: 'spanish', label: 'Spanish', native: 'Español', prompt: 'natural conversational Spanish' },
  { id: 'portuguese', label: 'Portuguese', native: 'Português', prompt: 'natural conversational Portuguese' },
  { id: 'indonesian', label: 'Indonesian', native: 'Bahasa Indonesia', prompt: 'natural conversational Indonesian' },
  { id: 'arabic', label: 'Arabic', native: 'العربية', prompt: 'natural conversational Arabic' },
  { id: 'french', label: 'French', native: 'Français', prompt: 'natural conversational French' },
  { id: 'german', label: 'German', native: 'Deutsch', prompt: 'natural conversational German' },
  { id: 'japanese', label: 'Japanese', native: '日本語', prompt: 'natural conversational Japanese' },
]

export const VOICES = [
  { id: 'Kore', label: 'Kore', gender: 'Female', tone: 'Warm and clear' },
  { id: 'Puck', label: 'Puck', gender: 'Male', tone: 'Upbeat and friendly' },
  { id: 'Charon', label: 'Charon', gender: 'Male', tone: 'Deep and cinematic' },
  { id: 'Fenrir', label: 'Fenrir', gender: 'Male', tone: 'Confident and bold' },
  { id: 'Aoede', label: 'Aoede', gender: 'Female', tone: 'Bright and lively' },
  { id: 'Leda', label: 'Leda', gender: 'Female', tone: 'Youthful and soft' },
  { id: 'Orus', label: 'Orus', gender: 'Male', tone: 'Authoritative and newsy' },
  { id: 'Zephyr', label: 'Zephyr', gender: 'Female', tone: 'Light and energetic' },
]

export const STYLES = [
  { id: 'bold', label: 'Bold', desc: 'Large punchy captions, dark frame and strong contrast.' },
  { id: 'clean', label: 'Clean', desc: 'Minimal captions on a bright card. Great for news and explainers.' },
  { id: 'cinema', label: 'Cinema', desc: 'Letterbox feel, warm highlights and dramatic pacing.' },
  { id: 'neon', label: 'Neon', desc: 'Glowing accent colours and high-energy social captions.' },
  { id: 'paper', label: 'Paper', desc: 'Cream cards, black type and a calm editorial look.' },
]

export const MUSIC = [
  { id: 'auto', label: 'Auto (match template)' },
  { id: 'none', label: 'No music' },
  { id: 'chill', label: 'Chill pad' },
  { id: 'cinematic', label: 'Cinematic strings' },
  { id: 'upbeat', label: 'Upbeat pulse' },
  { id: 'dramatic', label: 'Dramatic tension' },
]

export const TRANSITIONS = [
  { id: 'auto', label: 'Auto (match template)' },
  { id: 'fade', label: 'Soft fade' },
  { id: 'cut', label: 'Hard cut' },
]

export const CAPTION_STYLES = [
  { id: 'auto', label: 'Match template' },
  { id: 'bold', label: 'Bold box' },
  { id: 'minimal', label: 'Minimal text' },
  { id: 'boxed', label: 'Light highlight' },
  { id: 'none', label: 'No captions' },
]

export const ASPECTS = [
  { id: '9:16', label: '9:16 Shorts and Reels', width: 1080, height: 1920 },
  { id: '1:1', label: '1:1 Feed square', width: 1080, height: 1080 },
  { id: '16:9', label: '16:9 YouTube widescreen', width: 1920, height: 1080 },
]

export const VISUAL_MODES = [
  {
    id: 'trending',
    label: 'Trending photos (YouTube)',
    desc: 'Real photos and thumbnails pulled from trending YouTube videos.',
    paidOnly: false,
  },
  {
    id: 'cartoon',
    label: 'AI cartoon (Gemini)',
    desc: 'AI drawn cartoon character scenes, one character across the whole video.',
    paidOnly: true,
  },
]

export const CHARACTER_PRESETS = [
  {
    id: 'cute-baby',
    label: 'Cute baby',
    desc: 'Funny baby reaction (like "baby to viral")',
    prompt:
      'a cute 3D cartoon baby girl with big sparkling dark eyes, round chubby cheeks, a short black bob haircut with a tiny side ponytail, wearing a light blue romper with white flower print, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel pink gradient background',
  },
  {
    id: 'funny-animal',
    label: 'Funny animal',
    desc: 'Funny cat / dog comedy character',
    prompt:
      'a funny 3D cartoon orange tabby cat with big glossy green eyes, round face, tiny pink nose and striped fur, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel pink gradient background',
  },
  {
    id: 'cartoon-kid',
    label: 'Cartoon kid',
    desc: 'Curious cartoon boy in T-shirt and sneakers',
    prompt:
      'a curious 3D cartoon boy with messy black hair, big brown eyes, a yellow and white striped t-shirt, blue shorts and red sneakers, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel pink gradient background',
  },
  {
    id: 'sheru-bhai',
    label: 'Sheru Bhai',
    desc: 'Desi dog cartoon comedy (Sheru vs Billa style)',
    prompt:
      'a cartoon Indian village dog character named Sheru with a funny brave expression, wearing a small red turban and a simple kurta, big glossy eyes, Indian animated comedy show style, warm colours, expressive face, simple village background',
  },
  {
    id: 'billa',
    label: 'Billa',
    desc: 'Cat comedy character (Sheru vs Billa style)',
    prompt:
      'a cartoon black-and-white cat character named Billa with a mischievous funny expression, big round eyes, twitching whiskers, Indian animated comedy show style, warm colours, expressive face, simple village background',
  },
  {
    id: 'sheru-billa',
    label: 'Sheru + Billa',
    desc: 'Both desi characters together for comedy scenes',
    prompt:
      'Sheru the brave dog in a red turban and kurta standing next to Billa the mischievous black-and-white cat, both cartoon Indian comedy characters with expressive faces, Indian animated show style, warm colours, simple village background',
  },
  {
    id: 'mascot',
    label: 'Funny mascot',
    desc: 'Goofy 3D mascot character',
    prompt:
      'a goofy 3D cartoon mascot character with a round green bean-shaped body, big white eyes, a permanent silly grin, tiny arms and red sneakers, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel pink gradient background',
  },
  {
    id: 'anime',
    label: 'Anime character',
    desc: 'Cheerful anime character',
    prompt:
      'a cheerful anime girl with long straight dark blue hair, large violet eyes, a red hoodie and a white pleated skirt, clean line art, cel shaded, vibrant colours, soft lighting, simple pastel pink background',
  },
]

export const MOTIONS = [
  { id: 'auto', label: 'Auto (match visual mode)' },
  { id: 'zoom', label: 'Slow zoom' },
  { id: 'pan', label: 'Horizontal pan' },
  { id: 'none', label: 'Static frame' },
]

export const DURATIONS = [
  { value: 30, label: '30 seconds', detail: '5 scenes, quick hook' },
  { value: 45, label: '45 seconds', detail: '6 scenes, more detail' },
]

export function languageById(id) {
  return LANGUAGES.find((item) => item.id === id) || LANGUAGES[0]
}

export function voiceById(id) {
  return VOICES.find((item) => item.id === id) || VOICES[0]
}

export function styleById(id) {
  return STYLES.find((item) => item.id === id) || STYLES[0]
}

export function aspectById(id) {
  return ASPECTS.find((item) => item.id === id) || ASPECTS[0]
}

export function normalizeOption(list, value, fallback) {
  return list.some((item) => item.id === value) ? value : fallback
}

function pickId(list, value, fallback) {
  return list.some((item) => item.id === value) ? value : fallback
}

/**
 * Single place that turns saved settings + per-run overrides into safe render
 * and script options. Invalid values fall back instead of breaking a run.
 *
 * The overrides always win over the saved settings, no matter whether they
 * arrive in snake_case (the API body) or camelCase (an already normalised
 * creative object).
 */
export function creativeFromSettings(settings = {}, overrides = {}) {
  const value = (...keys) => {
    for (const key of keys) {
      const found = overrides[key]
      if (found !== undefined && found !== null && found !== '') return found
    }
    for (const key of keys) {
      const found = settings[key]
      if (found !== undefined && found !== null && found !== '') return found
    }
    return undefined
  }

  const duration = Number(value('duration'))
  return {
    language: pickId(LANGUAGES, value('language'), 'hinglish'),
    voice: pickId(VOICES, value('voice'), 'Kore'),
    style: pickId(STYLES, value('style'), 'bold'),
    music: pickId(MUSIC, value('music'), 'auto'),
    transition: pickId(TRANSITIONS, value('transition'), 'auto'),
    captionStyle: pickId(CAPTION_STYLES, value('caption_style', 'captionStyle'), 'auto'),
    aspect: pickId(ASPECTS, value('aspect'), '9:16'),
    duration: Number.isFinite(duration) ? Math.max(20, Math.min(60, Math.round(duration))) : 35,
    watermark: String(value('watermark') ?? '').trim().slice(0, 80),
    visualMode: pickId(VISUAL_MODES, value('visual_mode', 'visualMode'), 'trending'),
    characterPreset: String(value('character_preset', 'characterPreset') ?? 'cute-baby').slice(0, 40),
    characterPrompt: String(value('character_prompt', 'characterPrompt') ?? '')
      .trim()
      .slice(0, 600),
    motion: pickId(MOTIONS, value('motion'), 'auto'),
  }
}

export function optionsPayload() {
  return {
    languages: LANGUAGES,
    voices: VOICES,
    styles: STYLES,
    music: MUSIC,
    transitions: TRANSITIONS,
    captionStyles: CAPTION_STYLES,
    aspects: ASPECTS,
    durations: DURATIONS,
    visualModes: VISUAL_MODES,
    characterPresets: CHARACTER_PRESETS,
    motions: MOTIONS,
  }
}
