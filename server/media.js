import path from 'node:path'

export const VIDEO_EXT = /\.(mp4|mov|webm|mkv|m4v)$/i
export const IMAGE_EXT = /\.(jpe?g|png|webp|gif)$/i

export function mimeFor(filename) {
  const ext = path.extname(filename).toLowerCase()
  return (
    {
      '.mp4': 'video/mp4',
      '.mov': 'video/quicktime',
      '.webm': 'video/webm',
      '.mkv': 'video/x-matroska',
      '.m4v': 'video/x-m4v',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    }[ext] || 'application/octet-stream'
  )
}

export function demoVideoUrl(id) {
  return `https://www.youtube.com/watch?v=demo${id.slice(0, 8)}`
}

export function demoReelUrl(id) {
  return `https://www.instagram.com/reel/demo${id.slice(0, 8)}/`
}
