import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/server/agent/productionPipeline.js'
let content = fs.readFileSync(p, 'utf8')

// Fix circular import: import uploadVideo dynamically inside the function, not at top
content = content.replace("import { uploadVideo } from './pilot.js'\n", '')

// Replace the uploadVideo(...) call inside the publish block with a dynamic import
const oldPublish = `    const uploaded = await uploadVideo({`
const newPublish = `    const { uploadVideo } = await import('./pilot.js')\n    const uploaded = await uploadVideo({`

if (content.includes(oldPublish)) {
  content = content.replace(oldPublish, newPublish)
  console.log('UPLOADVIDEO DYNAMIC IMPORT ADDED')
} else {
  console.log('UPLOADVIDEO CALL NOT FOUND - checking...')
  if (content.includes('uploadVideo(')) {
    console.log('uploadVideo( is present in file')
  } else {
    console.log('uploadVideo( NOT found')
  }
}

// Remove unused cartoon.js import (generateCartoonScenes, characterSheet)
content = content.replace("import { generateCartoonScenes, characterSheet as oldCharacterSheet } from './cartoon.js'\n", '')
console.log('UNUSED CARTOON.JS IMPORT REMOVED')

fs.writeFileSync(p, content, 'utf8')
console.log('PRODUCTIONPIPELINE.JS IMPORTS FIXED')
