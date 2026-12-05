import { createHmac, timingSafeEqual } from 'node:crypto'

const secret = () => process.env.APP_SECRET || 'dev-secret-change-me'

function b64url(value) {
  return Buffer.from(value).toString('base64url')
}

export function signState(payload) {
  const body = b64url(JSON.stringify({ ...payload, exp: Date.now() + 10 * 60 * 1000 }))
  const sig = createHmac('sha256', secret()).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyState(state) {
  if (!state || !state.includes('.')) return null
  const [body, sig] = state.split('.')
  const expected = createHmac('sha256', secret()).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!payload.exp || payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

export function mediaToken() {
  return createHmac('sha256', secret()).update(`${Date.now()}-${Math.random()}`).digest('base64url').slice(0, 24)
}
