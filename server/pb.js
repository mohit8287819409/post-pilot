import PocketBase from 'pocketbase'

export const PB_URL = process.env.PB_URL || 'http://127.0.0.1:8090'
export const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

let adminPromise = null

export async function asAdmin() {
  if (pb.authStore.isValid && pb.authStore.isSuperuser) return pb
  if (!adminPromise) {
    adminPromise = pb
      .collection('_superusers')
      .authWithPassword(
        process.env.PB_ADMIN_EMAIL || 'admin@postpilot.local',
        process.env.PB_ADMIN_PASSWORD || 'PostPilot123!',
      )
      .finally(() => {
        adminPromise = null
      })
  }
  await adminPromise
  return pb
}

export async function waitForPocketBase(timeoutMs = 30000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${PB_URL}/api/health`)
      if (res.ok) return true
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`PocketBase did not start at ${PB_URL}`)
}

export async function pbAdminFetch(path, options = {}) {
  await asAdmin()
  const headers = new Headers(options.headers || {})
  headers.set('Authorization', pb.authStore.token)
  return fetch(`${PB_URL}${path}`, { ...options, headers })
}

export function publicFileUrl(record, filename) {
  return `${PB_URL}/api/files/${record.collectionId}/${record.id}/${encodeURIComponent(filename)}`
}
