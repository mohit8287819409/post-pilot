import { CHARACTER_PRESETS, VOICES, languageById, styleById } from './options.js'

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

const MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
].filter(Boolean)

export async function geminiJson(prompt, { temperature = 0.9 } = {}) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set in .env')
  let lastError = null
  for (const model of MODELS) {
    let res
    try {
      res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature },
        }),
        signal: AbortSignal.timeout(60_000),
      })
    } catch (err) {
      lastError = new Error(`${model} request failed: ${err.message}`)
      continue
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      lastError = new Error(data?.error?.message || `Gemini request failed (${res.status})`)
      if ([401, 403, 429].includes(res.status)) throw lastError
      continue
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    try {
      return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    } catch {
      lastError = new Error('Gemini returned an unreadable response')
    }
  }
  throw lastError || new Error('No Gemini model was available')
}

export function geminiText(prompt, { temperature = 0.7 } = {}) {
  return geminiJson(prompt, { temperature })
}

/**
 * Story Engine — automatically writes an original kids' story from a simple
 * instruction. Creates plot, characters, scenes, dialogue, and emotional arc.
 */
export async function generateStory({
  instruction,
  niche = '',
  language = 'hinglish',
  tone = 'funny',
  duration = 45,
}) {
  const length = Number(duration) || 45
  const sceneCount = length <= 30 ? 6 : length <= 45 ? 8 : 10
  const wordTarget = length <= 30 ? '120 to 150' : length <= 45 ? '180 to 240' : '300 to 400'

  const langPrompt =
    language === 'hindi'
      ? 'Hindi (Devanagari script)'
      : language === 'english'
        ? 'English'
        : 'Hinglish (Hindi + English mixed, Roman script)'

  const prompt = `You are an award-winning children's story writer and animation director for YouTube Shorts.
Write an ORIGINAL, high-quality animated kids story video about:

INSTRUCTION: ${instruction}
NICHE: ${niche || 'kids comedy'}
TONE: ${tone}
LANGUAGE: Write ALL dialogue, narration, captions, titles and descriptions in ${langPrompt}.
DURATION: About ${length} seconds, divided into ${sceneCount} scenes.
WORD TOTAL: Write about ${wordTarget} words of dialogue + narration across all scenes.

Reply with strict JSON only in exactly this shape:
{
  "title": "Catchy YouTube Shorts title under 60 chars, no emoji, Hindi/Hinglish",
  "hook": "The opening line spoken in scene 1, max 12 words, grabs attention instantly",
  "description": "2-3 sentence description for YouTube with a soft call to action",
  "tags": ["8-12 lowercase Hindi/Hinglish keywords"],
  "moral": "One-line moral or lesson kids learn from this story",
  "storySummary": "2-3 sentence summary of the complete story",
  "scenes": [
    {
      "sceneNumber": 1,
      "narration": "Spoken dialogue/narration for this scene, 15-25 words, in ${langPrompt}",
      "onScreen": "Max 6 words shown on screen as caption, in ${langPrompt}",
      "sceneDescription": "Detailed description of what happens in this scene (action, emotion, movement)",
      "visualPrompt": "English image generation prompt: cinematic 3D cartoon, character details, setting, lighting, camera angle, no text",
      "characterAction": "What the main character does in this scene",
      "characterExpression": "Facial expression (happy, surprised, sad, scared, excited, angry, laughing)",
      "cameraAngle": "Camera shot (close-up, medium, wide, over-shoulder, low-angle, high-angle)",
      "cameraMovement": "Camera move (slow-zoom-in, slow-zoom-out, pan-left, pan-right, dolly-in, static)",
      "lighting": "Lighting style (bright-day, warm-sunset, soft-indoor, magical-glow, moonlight)",
      "soundEffect": "Sound effect needed (laugh, gasp, door-creak, music-swell, animal-sound, etc)",
      "duration": "Scene length in seconds (number, e.g. 6)"
    }
  ]
}

Rules:
- Create ORIGINAL characters — do not copy copyrighted characters (no Sheru, Billa, Chhota Bheem, Mickey, etc.)
- The same main character appears in every scene with identical appearance
- Every scene must have a clear action and emotion
- Open with a strong hook, build one funny/surprising moment, end with a satisfying conclusion
- Suitable for children and family audiences (no violence, no scary content)
- Every scene must advance the story — no filler
- The visualPrompt must be in English and highly detailed for image generation
- No emoji anywhere, no hashtags in narration, title under 60 characters`

  const story = await geminiJson(prompt)
  const scenes = Array.isArray(story.scenes) ? story.scenes : []
  return {
    title: String(story.title || instruction).slice(0, 100),
    hook: String(story.hook || '').slice(0, 160),
    description: String(story.description || '').slice(0, 4800),
    moral: String(story.moral || '').slice(0, 200),
    storySummary: String(story.storySummary || '').slice(0, 500),
    tags: (Array.isArray(story.tags) ? story.tags : []).map((t) => String(t).toLowerCase()).slice(0, 15),
    language: language,
    tone: tone,
    duration: length,
    sceneCount: sceneCount,
    scenes: scenes
      .map((scene, i) => ({
        sceneNumber: scene.sceneNumber ?? i + 1,
        narration: String(scene.narration || '').trim(),
        onScreen: String(scene.onScreen || '').trim(),
        sceneDescription: String(scene.sceneDescription || '').trim(),
        visualPrompt: String(scene.visualPrompt || '').trim(),
        characterAction: String(scene.characterAction || '').trim(),
        characterExpression: String(scene.characterExpression || 'happy').trim(),
        cameraAngle: String(scene.cameraAngle || 'medium').trim(),
        cameraMovement: String(scene.cameraMovement || 'slow-zoom-in').trim(),
        lighting: String(scene.lighting || 'bright-day').trim(),
        soundEffect: String(scene.soundEffect || 'none').trim(),
        duration: Number(scene.duration) || Math.round(length / scenes.length),
      }))
      .filter((scene) => scene.narration)
      .slice(0, sceneCount),
  }
}

function sanitizeTopic(topic='') {
  const banned = /sheru|billa|chhota bheem|bheem|doraemon|shinchan|pokemon|marvel|avengers|spiderman|batman|superman|gta|minecraft|harry potter|elsa|frozen|mickey|tom and jerry|oggy|motu patlu|peppa|ben 10/ig
  let t = String(topic || '').trim()
  if (banned.test(t)) {
    t = t.replace(banned, 'an original cartoon character')
    t = ('Original story inspired by adventure comedy: ' + t).slice(0, 140)
  }
  return t
}

export async function generateShotList({
  topic,
  niche = '',
  tone = 'energetic',
  duration = 35,
  reference = [],
  language = 'hinglish',
  style = 'bold',
  visualMode = 'cartoon',
  characterPreset = 'cute-baby',
  characterPrompt = '',
  referenceBrief = null,
}) {
  const refs = reference.slice(0, 6)
  const lang = languageById(language)
  const look = styleById(style)
  const preset = CHARACTER_PRESETS.find((item) => item.id === characterPreset) || CHARACTER_PRESETS[0]
  const safeTopic = sanitizeTopic(topic)
  const length = Number(duration) || 35
  const sceneCount = length <= 20 ? 4 : length <= 35 ? 5 : 6
  const styleDesc = visualMode === 'cartoon'
    ? (characterPrompt || preset.prompt)
    : (characterPrompt || 'Original cinematic 3D animated explainer style, one consistent original mascot/subject, expressive face, clean background, high detail, no real people, no copyrighted characters')

  const prompt = `You are a short-form vertical video director. Create a hook-first shot list for a ${length}s video.
TOPIC: ${safeTopic}
NICHE: ${niche || safeTopic}
TONE: ${tone}
VISUAL MODE: ${visualMode}
LANGUAGE: narration and onScreen in ${lang.prompt}. visualPrompt and motionPrompt must be in English.
VISUAL STYLE: ${look.label} - ${look.desc}
CHARACTER/STYLE (reuse exactly in every scene): ${styleDesc}
STYLE BRIEF (follow this art style, pacing and caption style, but use an ORIGINAL character and ORIGINAL story - never copy named characters/brands):
${JSON.stringify(referenceBrief || {})}
Guard: ${referenceBrief?.conceptGuard || 'original only'}
${refs.length ? `TRENDING REFERENCES (borrow patterns only, never copy visuals/names):\n${refs.map((r) => '- ' + r).join('\n')}` : ''}

Return strict JSON only:
{
  "title": "under 70 chars",
  "hook": "first spoken line, max 12 words",
  "description": "2-3 sentences + soft CTA",
  "tags": ["8-12 lowercase keywords"],
  "visualQuery": "3-6 English words",
  "scenes": [
    {
      "narration": "spoken line for this scene",
      "onScreen": "max 6 words",
      "visualPrompt": "detailed English image prompt for original AI generation, include same character/style, action, setting, camera, lighting, no text/logo/watermark",
      "motionPrompt": "what moves: subject action, camera move, expression, subtle motion",
      "duration": 4
    }
  ]
}

Rules: exactly ${sceneCount} scenes. Scene 1 is 0-2s hook (fast, curiosity). Middle scenes escalate. Final scene has payoff + loop/CTA. Total duration about ${length}s. Each duration 3-8 seconds. onScreen <= 6 words. Original characters/subjects only; no copyrighted characters, no real celebrities, no brand logos, no text in image. Keep same character/style description in every visualPrompt.`

  const script = await geminiJson(prompt)
  const scenes = Array.isArray(script.scenes) ? script.scenes : []
  const normalized = scenes
    .map((scene, i) => ({
      sceneNumber: i + 1,
      narration: String(scene.narration || '').trim(),
      onScreen: String(scene.onScreen || '').trim().split(/s+/).slice(0, 6).join(' '),
      visualPrompt: String(scene.visualPrompt || scene.scenePrompt || scene.sceneDescription || '').trim(),
      motionPrompt: String(scene.motionPrompt || scene.characterAction || 'subtle natural movement, slow camera push-in, expressive face').trim(),
      duration: Math.max(3, Math.min(8, Number(scene.duration) || Math.round(length / Math.max(1, scenes.length || sceneCount)))),
      sceneDescription: String(scene.visualPrompt || scene.scenePrompt || scene.sceneDescription || '').trim(),
      characterAction: String(scene.motionPrompt || scene.characterAction || 'natural movement').trim(),
      characterExpression: String(scene.characterExpression || 'engaged').trim(),
      cameraAngle: String(scene.cameraAngle || 'medium').trim(),
      cameraMovement: String(scene.cameraMovement || 'slow-zoom-in').trim(),
      lighting: String(scene.lighting || 'cinematic').trim(),
    }))
    .filter((scene) => scene.narration)
    .slice(0, sceneCount)

  return {
    title: String(script.title || safeTopic).slice(0, 100),
    hook: String(script.hook || normalized[0]?.narration || '').slice(0, 160),
    description: String(script.description || '').slice(0, 4800),
    visualQuery: String(script.visualQuery || safeTopic).trim().slice(0, 120),
    language: lang.id,
    style: look.id,
    characterPreset: preset.id,
    tags: (Array.isArray(script.tags) ? script.tags : []).map((t) => String(t).toLowerCase()).slice(0, 15),
    scenes: normalized,
  }
}

export async function generateScript({
  topic,
  niche = '',
  tone = 'energetic',
  duration = 35,
  reference = [],
  language = 'hinglish',
  style = 'bold',
}) {
  const refs = reference.slice(0, 5)
  const lang = languageById(language)
  const look = styleById(style)
  const length = Number(duration) || 35
  const sceneTarget = length <= 32 ? '5 scenes' : length >= 43 ? '6 scenes' : '5 to 6 scenes'
  const wordTarget = length <= 32 ? '90 to 110' : length >= 43 ? '130 to 155' : '100 to 125'
  const prompt = `You are a short-form video writer and director for YouTube Shorts, Instagram Reels and TikTok.
Write a complete vertical video package that sounds natural when spoken for about ${length} seconds.

TOPIC: ${topic}
NICHE: ${niche || topic}
TONE: ${tone}
LANGUAGE: Write every narration line, on-screen caption and the title in ${lang.prompt}. The description and tags may stay in English for reach.
VISUAL STYLE: ${look.label} — ${look.desc}
${refs.length ? `TRENDING REFERENCES (borrow the pattern, not the words):\n${refs.map((r) => '- ' + r).join('\n')}` : ''}

Reply with strict JSON only in exactly this shape:
{
  "title": "clickable title under 70 chars, no clickbait lies",
  "hook": "the first line spoken, max 14 words",
  "description": "2-3 sentence description with a soft call to action",
  "tags": ["8-12 lowercase keywords"],
  "visualQuery": "3-6 English words for the best image of the whole topic",
  "scenes": [
    {
      "narration": "two spoken sentences, 18 to 28 words",
      "onScreen": "max 7 words shown on screen, in the chosen language",
      "visualQuery": "3-6 English search words for the exact image this scene should show"
    }
  ]
}

Rules: ${sceneTarget}. Write ${wordTarget} words of narration in total. Every scene must teach or reveal something specific — no filler. The visualQuery must always be in English and name the real subject so an image search finds the right footage — for example "GTA 6 gameplay", "Avengers Doomsday trailer scene", "Tarak Mehta comedy", "Shero Bhai movie". No emoji anywhere. No hashtags inside narration. Keep the title under 70 characters.`

  const script = await geminiJson(prompt)
  const scenes = Array.isArray(script.scenes) ? script.scenes : []
  return {
    title: String(script.title || topic).slice(0, 100),
    hook: String(script.hook || '').slice(0, 160),
    description: String(script.description || '').slice(0, 4800),
    visualQuery: String(script.visualQuery || '').trim().slice(0, 120),
    language: lang.id,
    style: look.id,
    tags: (Array.isArray(script.tags) ? script.tags : []).map((t) => String(t).toLowerCase()).slice(0, 15),
    scenes: scenes
      .map((scene) => ({
        narration: String(scene.narration || '').trim(),
        onScreen: String(scene.onScreen || '').trim(),
        visualQuery: String(scene.visualQuery || '').trim().slice(0, 120),
      }))
      .filter((scene) => scene.narration)
      .slice(0, 6),
  }
}

/**
 * Writes a comedy short for the AI cartoon mode. The narration and the
 * on-screen caption stay in the chosen language, while `scenePrompt` is
 * always English because it is fed straight to the image model.
 */
export async function generateCartoonScript({
  topic,
  niche = '',
  tone = 'funny',
  duration = 25,
  language = 'hinglish',
  style = 'bold',
  characterPreset = 'cute-baby',
}) {
  const lang = languageById(language)
  const preset =
    CHARACTER_PRESETS.find((item) => item.id === characterPreset) || CHARACTER_PRESETS[0]
  const length = Number(duration) || 25
  const sceneTarget = length <= 22 ? '4 scenes' : length >= 40 ? '6 scenes' : '5 scenes'
  const wordTarget = length <= 22 ? '70 to 90' : length >= 40 ? '120 to 140' : '90 to 115'

  const prompt = `You are a comedy writer and storyboard artist for AI cartoon short videos (YouTube Shorts, Instagram Reels, TikTok).
Write a funny, wholesome vertical cartoon short that plays for about ${length} seconds.

TOPIC: ${topic}
NICHE: ${niche || topic}
TONE: ${tone}
CHARACTER: ${preset.label} — ${preset.prompt}
LANGUAGE: Write the narration, the on-screen captions and the title in ${lang.prompt}.
STORYBOARD LANGUAGE: the scenePrompt field must always be written in English, because an image model reads it.

Reply with strict JSON only in exactly this shape:
{
  "title": "clickable title under 70 chars, no emoji",
  "hook": "the first line spoken, max 14 words",
  "description": "2-3 sentence description with a soft call to action",
  "tags": ["8-12 lowercase keywords"],
  "scenes": [
    {
      "narration": "two spoken sentences, 16 to 24 words",
      "onScreen": "max 7 words shown on screen, in the chosen language",
      "scenePrompt": "English storyboard for one cartoon frame: the character, its action, its facial expression, the camera framing and the background"
    }
  ]
}

Rules: ${sceneTarget}. Write ${wordTarget} words of narration in total. The story must open with a situation the character reacts to, build one funny beat and close with a punchline the viewer can smile at. The same single character appears in every scene — never add a second character unless the story needs one, and keep the design identical. Every scenePrompt must describe one single frame with a clear action and a clear expression, like "the baby tilts its head in confusion, eyes wide, one eyebrow raised, holding a phone, medium shot, soft pastel bedroom background". No text, no logos and no captions inside the picture. No emoji anywhere. Keep the title under 70 characters.`

  const script = await geminiJson(prompt)
  const scenes = Array.isArray(script.scenes) ? script.scenes : []
  return {
    title: String(script.title || topic).slice(0, 100),
    hook: String(script.hook || '').slice(0, 160),
    description: String(script.description || '').slice(0, 4800),
    visualQuery: '',
    language: lang.id,
    style: styleById(style).id,
    characterPreset: preset.id,
    tags: (Array.isArray(script.tags) ? script.tags : []).map((t) => String(t).toLowerCase()).slice(0, 15),
    scenes: scenes
      .map((scene) => ({
        narration: String(scene.narration || '').trim(),
        onScreen: String(scene.onScreen || '').trim(),
        scenePrompt: String(scene.scenePrompt || scene.onScreen || scene.narration || '').trim().slice(0, 400),
      }))
      .filter((scene) => scene.narration)
      .slice(0, 6),
  }
}

const TTS_MODELS = [
  process.env.GEMINI_TTS_MODEL,
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
].filter(Boolean)

const VOICE_NAMES = VOICES.map((item) => item.id)

export async function synthesizeSpeech(text, { voice = 'Kore' } = {}) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set in .env')
  const preferred = VOICE_NAMES.includes(voice) ? voice : 'Kore'
  let lastError = null
  for (const model of TTS_MODELS) {
    for (const voiceName of [preferred, ...VOICE_NAMES.filter((v) => v !== preferred)]) {
      let res
      try {
        res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: text }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName } },
              },
            },
          }),
          signal: AbortSignal.timeout(60_000),
        })
      } catch (err) {
        lastError = new Error(`${model} voice ${voiceName} failed: ${err.message}`)
        continue
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        lastError = new Error(data?.error?.message || `Gemini TTS failed (${res.status})`)
        if (res.status === 429 || res.status === 401 || res.status === 403) {
          break
        }
        if (res.status === 404) break
        continue
      }
      const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.mimeType?.startsWith('audio/'))
      if (inline?.inlineData?.data) {
        return {
          buffer: Buffer.from(inline.inlineData.data, 'base64'),
          mimeType: inline.inlineData.mimeType,
          voice: voiceName,
          model,
        }
      }
      lastError = new Error('Gemini returned no audio')
    }
  }
  throw lastError || new Error('Could not synthesize speech')
}
