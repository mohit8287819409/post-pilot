import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/server/agent/pilot.js'
let content = fs.readFileSync(p, 'utf8')

// Add productionMode to runAgent destructuring
const oldSig = "  onLog = () => {},\n  options = {},\n  platforms = [],\n  topicCategory = '',\n}) {"
const newSig = "  onLog = () => {},\n  options = {},\n  platforms = [],\n  topicCategory = '',\n  productionMode = false,\n}) {"

if (content.includes(oldSig)) {
  content = content.replace(oldSig, newSig)
  fs.writeFileSync(p, content, 'utf8')
  console.log('PRODUCTIONMODE ADDED TO RUNAGENT SIGNATURE')
} else {
  console.log('SIGNATURE NOT FOUND, checking...')
  // Try to find the runAgent signature more loosely
  const idx = content.indexOf('topicCategory = \'\',\n}) {')
  console.log('topicCategory found at:', idx)
}
