import { demoReelUrl, demoVideoUrl, VIDEO_EXT, IMAGE_EXT } from '../media.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const mock = {
  id: 'mock',
  async publish({ post, target }) {
    await sleep(1200)
    const id = `${post.id}${target.id}`.replace(/[^a-z0-9]/gi, '')
    return target.platform === 'youtube'
      ? { remoteId: `demo-${id}`, remoteUrl: demoVideoUrl(id) }
      : { remoteId: `demo-${id}`, remoteUrl: demoReelUrl(id) }
  },
}

export function needsVideo(files) {
  return files.find((f) => VIDEO_EXT.test(f))
}

export function needsImage(files) {
  return files.find((f) => IMAGE_EXT.test(f))
}
