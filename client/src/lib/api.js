import { pb } from './pb'

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' }
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (pb.authStore.token) headers.Authorization = `Bearer ${pb.authStore.token}`

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    signal,
  })

  let data = null
  try {
    data = await res.json()
  } catch {
    // empty response
  }
  if (!res.ok) {
    const error = new Error(data?.error || `Request failed (${res.status})`)
    error.status = res.status
    error.data = data
    throw error
  }
  return data
}

export function mediaUrl(record, filename, fileToken) {
  if (!record || !filename) return ''
  return pb.files.getURL(record, filename, fileToken ? { token: fileToken } : {})
}
