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

export const VISUAL_STYLES = [
  {
    id: 'pixar-3d',
    label: '3D Pixar-like',
    desc: 'Bright 3D cartoon with expressive characters and soft lighting.',
    prompt: 'Pixar-style 3D cartoon render, subsurface scattering skin, soft studio lighting, bright saturated colours, depth of field, octane render',
  },
  {
    id: 'flat-2d',
    label: '2D Flat Kids',
    desc: 'Clean flat vector kids animation style.',
    prompt: 'flat 2D vector kids illustration, thick clean outlines, bright solid colours, no shading, simple shapes, friendly shapes, educational video style',
  },
  {
    id: 'claymation',
    label: 'Clay / Stop-motion',
    desc: 'Claymation / stop-motion look with soft matte textures.',
    prompt: 'claymation stop-motion style, soft matte clay texture, fuzzy felt characters, gentle lighting, playful handmade look',
  },
  {
    id: 'storybook',
    label: 'Storybook',
    desc: 'Soft illustrated children book style.',
    prompt: 'children storybook illustration, watercolour textures, soft edges, gentle colours, hand-drawn lines, warm cosy lighting',
  },
  {
    id: 'neon-pop',
    label: 'Neon Pop',
    desc: 'High-energy neon social-media cartoon.',
    prompt: 'neon pop cartoon style, glowing accent colours, high contrast, energetic social video look, bold outlines',
  },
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
    id: 'chotu',
    label: 'Chotu',
    desc: 'Original curious cartoon boy',
    prompt:
      'an original 3D cartoon boy named Chotu with messy black hair, big expressive brown eyes, a yellow striped t-shirt, blue shorts and red sneakers, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel pink gradient background, original character design',
  },
  {
    id: 'babloo-bear',
    label: 'Babloo Bear',
    desc: 'Original friendly cartoon bear',
    prompt:
      'an original 3D cartoon bear cub named Babloo with soft light-brown fur, a cream belly patch, big glossy eyes, a tiny red bow tie, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel blue gradient background, original character design',
  },
  {
    id: 'mimi-mouse',
    label: 'Mimi Mouse',
    desc: 'Original cute cartoon mouse',
    prompt:
      'an original 3D cartoon mouse named Mimi with round grey ears, a small pink nose, big sparkling eyes, a polka-dot dress, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel yellow gradient background, original character design',
  },
  {
    id: 'tito-robot',
    label: 'Tito Robot',
    desc: 'Original funny robot mascot',
    prompt:
      'an original 3D cartoon robot named Tito with a rounded blue-and-white body, big expressive screen eyes, antenna on head, friendly smile, Pixar-style soft render, bright saturated colours, soft studio lighting, plain pastel green gradient background, original character design',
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
