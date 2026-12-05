import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/client/src/pages/Agent.jsx'
let content = fs.readFileSync(p, 'utf8')

// 1. Add productionMode to DEFAULT_FORM
const oldDefault = "  visual_mode: 'trending',\n  character_preset: 'cute-baby',\n  character_prompt: '',\n  motion: 'auto',\n}"
const newDefault = "  visual_mode: 'trending',\n  character_preset: 'cute-baby',\n  character_prompt: '',\n  motion: 'auto',\n  production_mode: false,\n}"

if (content.includes(oldDefault)) {
  content = content.replace(oldDefault, newDefault)
  console.log('DEFAULT_FORM updated')
} else {
  console.log('DEFAULT_FORM pattern not found')
}

// 2. Add production_mode to formFromSettings
const oldFormSettings = "    motion: settings.motion || 'auto',\n  }"
const newFormSettings = "    motion: settings.motion || 'auto',\n    production_mode: Boolean(settings.production_mode),\n  }"

if (content.includes(oldFormSettings)) {
  content = content.replace(oldFormSettings, newFormSettings)
  console.log('formFromSettings updated')
} else {
  console.log('formFromSettings pattern not found')
}

// 3. Add production_mode to the startRun API body
const oldStartRun = "          motion: form.motion,\n        },"
const newStartRun = "          motion: form.motion,\n          production_mode: form.production_mode,\n        },"

if (content.includes(oldStartRun)) {
  content = content.replace(oldStartRun, newStartRun)
  console.log('startRun body updated')
} else {
  console.log('startRun body pattern not found')
}

// 4. Add productionMode checkbox in hero actions
const oldHeroActions = `          <label className="agent-check">
            <input
              type="checkbox"
              checked={previewOnly}
              onChange={(e) => setPreviewOnly(e.target.checked)}
            />
            Preview only — do not publish
          </label>`

const newHeroActions = `          <label className="agent-check">
            <input
              type="checkbox"
              checked={previewOnly}
              onChange={(e) => setPreviewOnly(e.target.checked)}
            />
            Preview only — do not publish
          </label>
          <label className="agent-check">
            <input
              type="checkbox"
              checked={form.production_mode}
              onChange={(e) => setForm({ ...form, production_mode: e.target.checked })}
            />
            Production mode — create story, then wait for my approval before publishing
          </label>`

if (content.includes(oldHeroActions)) {
  content = content.replace(oldHeroActions, newHeroActions)
  console.log('Hero actions updated')
} else {
  console.log('Hero actions pattern not found')
}

fs.writeFileSync(p, content, 'utf8')
console.log('AGENT.JS UPDATED')
