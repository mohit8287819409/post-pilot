import { PB_URL } from './pb.js'

const cache = new Map()

export async function requireUser(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.replace(/^Bearer\s+/i, '').trim()
  if (!token) return res.status(401).json({ error: 'Please log in.' })

  const cached = cache.get(token)
  if (cached && cached.expires > Date.now()) {
    req.user = cached.user
    req.pbToken = token
    return next()
  }

  try {
    const response = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { Authorization: token },
    })
    if (!response.ok) throw new Error('invalid token')
    const data = await response.json()
    cache.set(token, { user: data.record, expires: Date.now() + 30_000 })
    req.user = data.record
    req.pbToken = data.token || token
    next()
  } catch {
    res.status(401).json({ error: 'Session expired. Please log in again.' })
  }
}

export function clearAuthCache(token) {
  cache.delete(token)
}
