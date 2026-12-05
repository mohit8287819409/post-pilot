import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/server/agent/pilot.js'
let content = fs.readFileSync(p, 'utf8')

// Add productionPipeline import after the existing creator import
const oldImport = "import { generateCartoonScript, generateScript, synthesizeSpeech } from './creator.js'"
const newImport = "import { generateCartoonScript, generateScript, synthesizeSpeech } from './creator.js'\nimport { runProductionPipeline } from './productionPipeline.js'"

if (!content.includes(oldImport)) {
  console.log('CREATOR IMPORT NOT FOUND')
  process.exit(1)
}
content = content.replace(oldImport, newImport)

// Now find the runAgent function signature and add productionMode handling
// We need to intercept at the top of runAgent: if productionMode is true AND
// visualMode is cartoon, delegate to runProductionPipeline instead.

const runAgentSig = "export async function runAgent({"
const sigIdx = content.indexOf(runAgentSig)
if (sigIdx === -1) {
  console.log('RUNAGENT SIGNATURE NOT FOUND')
  process.exit(1)
}

// Find the opening brace end and the running.set line to insert delegation
const runningSetMarker = "  running.set(userId, true)"
const runningIdx = content.indexOf(runningSetMarker, sigIdx)
if (runningIdx === -1) {
  console.log('RUNNING.SET NOT FOUND')
  process.exit(1)
}

// Find the end of the line after running.set(userId, true)
const lineEnd = content.indexOf('\n', runningIdx)
const insertPoint = lineEnd + 1

const delegationCode = `
  // Production pipeline (AI Kids Story Video Studio) — used when the user
  // requests productionMode with cartoon visuals. It goes through full story
  // generation, Character Bible, image-to-video animation, voiceover, render,
  // QC and (optionally) YouTube upload. Stops at 'preview' when publish=false
  // so the user can approve before publishing.
  if (productionMode) {
    const saved = await settingsFor(userId)
    const creativeCheck = creativeFromSettings(saved, options)
    if (creativeCheck.visualMode !== 'cartoon') {
      throw new Error('Production mode is currently available for AI cartoon videos only.')
    }
    return runProductionPipeline({
      userId,
      instruction,
      visibility,
      publish,
      runId,
      onLog,
      options,
      platforms,
      topicCategory,
    })
  }
`

content = content.slice(0, insertPoint) + delegationCode + content.slice(insertPoint)

fs.writeFileSync(p, content, 'utf8')
console.log('PILOT.JS UPDATED WITH PRODUCTION PIPELINE DELEGATION')
