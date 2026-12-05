import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/server/routes/agent.js'
let content = fs.readFileSync(p, 'utf8')

// Export settingsFor so productionPipeline can import it dynamically
const old = "async function settingsFor(userId) {"
const newStr = "export async function settingsFor(userId) {"

if (content.includes(old) && !content.includes("export async function settingsFor")) {
  content = content.replace(old, newStr)
  fs.writeFileSync(p, content, 'utf8')
  console.log('SETTINGSFOR EXPORTED FROM ROUTES/AGENT.JS')
} else {
  console.log('Already exported or not found')
}
