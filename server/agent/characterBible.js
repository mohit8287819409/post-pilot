import { CHARACTER_PRESETS } from './options.js'

/**
 * Character Bible — maintains a consistent character across every scene of a
 * video. Stores the full character design and generates image prompts that
 * keep the character identical (same face, clothes, proportions, colors).
 */

export class CharacterBible {
  constructor({ name, presetId, customPrompt, aspect = '9:16' } = {}) {
    this.name = name || 'Main Character'
    this.presetId = presetId || 'cute-baby'
    this.customPrompt = customPrompt || ''
    this.aspect = aspect
    this.referenceImage = null // { buffer, mimeType, interactionId }
    this.interactionId = '' // Gemini Interactions API previous_interaction_id
    this.styleConsistency = true

    const preset = CHARACTER_PRESETS.find((p) => p.id === presetId) || CHARACTER_PRESETS[0]
    this.baseDescription = customPrompt || preset.prompt
    this.label = preset.label
  }

  /**
   * Builds the character description that is prepended to every scene prompt,
   * ensuring the same character appears in every frame.
   */
  characterSheet() {
    const custom = String(this.customPrompt || '').trim()
    if (custom) {
      return `${custom}. KEEP THE EXACT SAME CHARACTER — same face, same hairstyle, same clothes, same body proportions, same colours in every scene. No text, no watermark, no logo, no borders.`
    }
    return `${this.baseDescription}. KEEP THE EXACT SAME CHARACTER — same face, same hairstyle, same clothes, same body proportions, same colours in every scene. No text, no watermark, no logo, no borders.`
  }

  /**
   * Builds a complete image generation prompt for a single scene, with the
   * character locked to the bible and scene-specific action/expression added.
   */
  scenePrompt({ sceneDescription, characterAction, characterExpression, cameraAngle, cameraMovement, lighting, index, total }) {
    const sheet = this.characterSheet()
    return [
      `Create a single high-quality cinematic 3D cartoon animation frame for a kids YouTube Shorts video.`,
      `CHARACTER BIBLE (must stay identical in every frame): ${sheet}`,
      `SCENE ${index + 1} of ${total}: ${sceneDescription}`,
      `CHARACTER ACTION: ${characterAction}`,
      `CHARACTER EXPRESSION: ${characterExpression}`,
      `CAMERA ANGLE: ${cameraAngle}`,
      `CAMERA MOVEMENT: ${cameraMovement}`,
      `LIGHTING: ${lighting}`,
      'Style requirements: Pixar/Disney-style 3D render, expressive face, detailed eyes and mouth, cinematic lighting, soft shadows, depth of field, rich colours, clean background, high resolution, 4K quality.',
      'Rules: one main character only, absolutely no text, no captions, no subtitles, no watermark, no logo, no borders, no distorted faces, no extra fingers, no broken body parts.',
      `Aspect ratio ${this.aspect}.`,
    ].join('\n')
  }

  setReferenceImage({ buffer, mimeType, interactionId }) {
    this.referenceImage = { buffer, mimeType, interactionId }
    if (interactionId) this.interactionId = interactionId
  }

  getReference() {
    return this.referenceImage
  }
}

export function createCharacterBible({ characterPreset = 'cute-baby', characterPrompt = '', aspect = '9:16', name }) {
  return new CharacterBible({ name, presetId: characterPreset, customPrompt: characterPrompt, aspect })
}
