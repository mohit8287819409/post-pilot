import { signState, verifyState } from '../server/state.js'

let passed = 0
let failed = 0

function assert(cond, msg) {
  if (cond) { passed++; console.log('PASS:', msg) }
  else { failed++; console.error('FAIL:', msg) }
}

// 1. State expiry
const state = signState({ action: 'google-login', exp: Date.now() + 10 * 60 * 1000 })
assert(typeof state === 'string' && state.includes('.'), 'signState produces dotted token')
const payload = verifyState(state)
assert(payload && payload.action === 'google-login', 'verifyState returns payload')

// 2. Bad state
assert(verifyState('garbage') === null, 'garbage state rejected')
assert(verifyState('nodot') === null, 'nodot state rejected')

// 3. Expired state
const expired = signState({ action: 'google-login', exp: Date.now() - 1000 })
assert(verifyState(expired) === null, 'expired state rejected')

// 4. Wrong action
const wrong = signState({ action: 'other', exp: Date.now() + 10 * 60 * 1000 })
assert(verifyState(wrong) === null, 'wrong action rejected')

// URL validation tests (mirror of agent.js regex)
const YOUTUBE_ID_RE = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})(?:[&?#].*)?$|^(?:https?:\/\/)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?#].*)?$/
function extractYouTubeId(url) {
  const m = String(url || '').trim().match(YOUTUBE_ID_RE)
  return m ? (m[1] || m[2]) : null
}
assert(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ') === 'dQw4w9WgXcQ', 'youtube watch URL')
assert(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ') === 'dQw4w9WgXcQ', 'youtu.be URL')
assert(extractYouTubeId('https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=2s') === 'dQw4w9WgXcQ', 'm.youtube with param')
assert(extractYouTubeId('https://evil.com/watch?v=dQw4w9WgXcQ') === null, 'evil domain rejected')
assert(extractYouTubeId('https://youtube.com/watch?v=short') === null, 'short id rejected')
assert(extractYouTubeId('not a url') === null, 'plain text rejected')
assert(extractYouTubeId('https://google.com/search?q=youtube') === null, 'google search rejected')

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
