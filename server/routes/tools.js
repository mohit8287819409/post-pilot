import express from 'express'
import { writeFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pb, pbAdminFetch } from '../pb.js'
import { requireUser } from '../auth.js'
import { mimeFor } from '../media.js'
import { generateCaptions, aiProviderInfo } from '../tools/captions.js'
import { buildSuggestions } from '../tools/besttime.js'
import { ffmpegAvailable, prepareFont, probeDuration, renderClip, suggestClips, withTempDir } from '../tools/shorts.js'

export const toolsRouter = express.Router()

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

function clipList(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((clip) => ({
      start: Math.max(0, Number(clip.start) || 0),
      end: Math.max(0, Number(clip.end) || 0),
      caption: String(clip.caption || '').slice(0, 300),
    }))
    .filter((clip) => clip.end > clip.start)
    .slice(0, 10)
}

async function getJob(req, res) {
  const job = await pb.collection('tool_jobs').getOne(req.params.id).catch(() => null)
  if (!job || job.user !== req.user.id) {
    res.status(404).json({ error: 'Job not found' })
    return null
  }
  return job
}

/* ------------------------------------------------------------------ *
 * Shorts maker
 * ------------------------------------------------------------------ */

toolsRouter.post('/shorts/upload', requireUser, ah(async (req, res) => {
  if (!ffmpegAvailable()) {
    return res.status(503).json({ error: 'ffmpeg is not available on this server.' })
  }
  const file = req.file
  if (!file) return res.status(400).json({ error: 'Pick a video file first.' })

  const aspect = ['9:16', '1:1', '16:9'].includes(req.body.aspect) ? req.body.aspect : '9:16'
  const form = new FormData()
  form.append('user', req.user.id)
  form.append('kind', 'shorts')
  form.append('status', 'ready')
  form.append('aspect', aspect)
  form.append(
    'source',
    new Blob([file.buffer], { type: file.mimetype || 'video/mp4' }),
    file.originalname || 'source.mp4',
  )

  const created = await pbAdminFetch('/api/collections/tool_jobs/records', {
    method: 'POST',
    body: form,
  })
  if (!created.ok) {
    const text = await created.text()
    throw new Error(`Could not store the upload (${created.status}) ${text.slice(0, 200)}`)
  }
  const job = await created.json()

  let duration = 0
  try {
    duration = await withTempDir(async (dir) => {
      const sourcePath = path.join(dir, 'source.mp4')
      const buffer = Buffer.from(
        await (
          await pbAdminFetch(
            `/api/files/${job.collectionId}/${job.id}/${encodeURIComponent(job.source[0])}`,
          )
        ).arrayBuffer(),
      )
      await writeFile(sourcePath, buffer)
      return probeDuration(sourcePath)
    })
  } catch (err) {
    await pb.collection('tool_jobs').delete(job.id).catch(() => {})
    return res.status(400).json({ error: `Could not read that video: ${err.message}` })
  }

  const updated = await pb.collection('tool_jobs').update(job.id, { duration })
  res.json({
    job: updated,
    duration,
    suggested: suggestClips(duration, 3),
    ffmpeg: true,
  })
}))

toolsRouter.post('/shorts/:id/render', requireUser, ah(async (req, res) => {
  const job = await getJob(req, res)
  if (!job) return

  const clips = clipList(req.body?.clips)
  if (!clips.length) return res.status(400).json({ error: 'Add at least one clip.' })
  if (!job.source?.length) return res.status(400).json({ error: 'The source video is missing.' })

  const aspect = ['9:16', '1:1', '16:9'].includes(req.body?.aspect) ? req.body.aspect : job.aspect || '9:16'

  await pb.collection('tool_jobs').update(job.id, { status: 'rendering', error: '' })

  try {
    const rendered = await withTempDir(async (dir) => {
      const sourcePath = path.join(dir, 'source.mp4')
      const sourceBuffer = Buffer.from(
        await (
          await pbAdminFetch(
            `/api/files/${job.collectionId}/${job.id}/${encodeURIComponent(job.source[0])}`,
          )
        ).arrayBuffer(),
      )
      await writeFile(sourcePath, sourceBuffer)
      await prepareFont(dir)

      const files = []
      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i]
        const outputName = `short_${Date.now()}_${i + 1}.mp4`
        const outputPath = path.join(dir, outputName)
        await renderClip({
          sourcePath,
          outputPath,
          start: clip.start,
          end: clip.end,
          caption: clip.caption,
          aspect,
          cwd: dir,
        })
        files.push({ name: outputName, buffer: await readFile(outputPath) })
      }
      return files
    })

    const form = new FormData()
    for (const file of rendered) {
      form.append('outputs', new Blob([file.buffer], { type: 'video/mp4' }), file.name)
    }
    const saved = await pbAdminFetch(`/api/collections/tool_jobs/records/${job.id}`, {
      method: 'PATCH',
      body: form,
    })
    if (!saved.ok) {
      const text = await saved.text()
      throw new Error(`Could not save the rendered clips (${saved.status}) ${text.slice(0, 200)}`)
    }
    const payload = await saved.json()
    const updated = await pb.collection('tool_jobs').update(job.id, {
      status: 'ready',
      clips,
      aspect,
      error: '',
    })
    res.json({ job: { ...updated, outputs: payload.outputs || updated.outputs }, clips })
  } catch (err) {
    await pb.collection('tool_jobs').update(job.id, { status: 'failed', error: err.message.slice(0, 1000) })
    res.status(500).json({ error: err.message || 'Could not render the clips' })
  }
}))

toolsRouter.get('/shorts/suggest', requireUser, ah(async (req, res) => {
  const duration = Number(req.query.duration) || 0
  const count = Number(req.query.count) || 3
  res.json({ clips: suggestClips(duration, count) })
}))

toolsRouter.get('/jobs/:id', requireUser, ah(async (req, res) => {
  const job = await getJob(req, res)
  if (!job) return
  res.json({ job })
}))

toolsRouter.get('/jobs/:id/files/:filename', requireUser, ah(async (req, res) => {
  const job = await getJob(req, res)
  if (!job) return
  const filename = req.params.filename
  const all = [...(job.source || []), ...(job.outputs || [])]
  if (!all.includes(filename)) return res.status(404).json({ error: 'File not found' })

  const upstream = await pbAdminFetch(
    `/api/files/${job.collectionId}/${job.id}/${encodeURIComponent(filename)}`,
    { headers: { Range: req.headers.range || '' } },
  )
  if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status).end()
  res.setHeader('Content-Type', mimeFor(filename))
  res.setHeader('Content-Length', upstream.headers.get('content-length') || '')
  res.setHeader('Accept-Ranges', 'bytes')
  const range = upstream.headers.get('content-range')
  if (range) res.setHeader('Content-Range', range)
  if (upstream.status === 206) res.status(206)
  res.send(Buffer.from(await upstream.arrayBuffer()))
}))

/* ------------------------------------------------------------------ *
 * AI captions
 * ------------------------------------------------------------------ */

toolsRouter.post('/captions', requireUser, ah(async (req, res) => {
  const topic = String(req.body?.topic || '').trim()
  if (!topic) return res.status(400).json({ error: 'Tell the tool what the post is about.' })
  const result = await generateCaptions({
    topic,
    platform: ['youtube', 'instagram', 'facebook', 'x', 'telegram'].includes(req.body?.platform)
      ? req.body.platform
      : 'youtube',
    tone: ['energetic', 'friendly', 'professional', 'bold'].includes(req.body?.tone)
      ? req.body.tone
      : 'energetic',
    extra: String(req.body?.extra || '').slice(0, 1000),
  })
  res.json({ ...result, ai: aiProviderInfo() })
}))

/* ------------------------------------------------------------------ *
 * Best time to post
 * ------------------------------------------------------------------ */

toolsRouter.get('/best-times', requireUser, ah(async (req, res) => {
  const posts = await pb.collection('posts').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  const targets = await pb.collection('post_targets').getFullList({
    filter: pb.filter('user = {:user}', { user: req.user.id }),
  })
  res.json(
    buildSuggestions({
      posts,
      targets,
      timezone: req.user.timezone || req.query.timezone || 'UTC',
    }),
  )
}))

/* ------------------------------------------------------------------ *
 * Creator community
 * ------------------------------------------------------------------ */

function authorView(author) {
  return {
    id: author?.id || '',
    name: author?.name || author?.username || 'Creator',
    avatar: author?.avatar || '',
  }
}

toolsRouter.get('/community', requireUser, ah(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const perPage = Math.min(50, Number(req.query.perPage) || 20)
  const list = await pb.collection('community_posts').getList(page, perPage, {
    sort: '-created',
  })
  const authors = await pb.collection('users').getFullList({ perPage: 500 })
  const byId = new Map(authors.map((a) => [a.id, a]))

  res.json({
    items: list.items.map((post) => ({
      id: post.id,
      title: post.title,
      body: post.body,
      tags: post.tags || [],
      likes: post.likes || [],
      likes_count: post.likes?.length || 0,
      replies_count: post.replies_count || 0,
      created: post.created,
      author: authorView(byId.get(post.author)),
      likedByMe: (post.likes || []).includes(req.user.id),
    })),
    total: list.totalItems,
  })
}))

toolsRouter.post('/community', requireUser, ah(async (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 200)
  const body = String(req.body?.body || '').trim().slice(0, 4000)
  if (!title) return res.status(400).json({ error: 'Give your question a title.' })
  if (!body) return res.status(400).json({ error: 'Add a little more detail.' })

  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 6)
    : []

  const post = await pb.collection('community_posts').create({
    author: req.user.id,
    title,
    body,
    tags,
    likes: [],
    likes_count: 0,
    replies_count: 0,
  })
  res.json({ item: { ...post, likedByMe: false, author: authorView(req.user) } })
}))

toolsRouter.post('/community/:id/like', requireUser, ah(async (req, res) => {
  const post = await pb.collection('community_posts').getOne(req.params.id).catch(() => null)
  if (!post) return res.status(404).json({ error: 'Post not found' })
  const likes = post.likes || []
  const liked = likes.includes(req.user.id)
  const next = liked ? likes.filter((id) => id !== req.user.id) : [...likes, req.user.id]
  await pb.collection('community_posts').update(post.id, { likes: next, likes_count: next.length })
  res.json({ liked: !liked, likes_count: next.length })
}))

toolsRouter.get('/community/:id/replies', requireUser, ah(async (req, res) => {
  const replies = await pb.collection('community_replies').getFullList({
    filter: pb.filter('post = {:post}', { post: req.params.id }),
    sort: 'created',
  })
  const authors = await pb.collection('users').getFullList({ perPage: 500 })
  const byId = new Map(authors.map((a) => [a.id, a]))
  res.json({
    items: replies.map((reply) => ({
      id: reply.id,
      body: reply.body,
      created: reply.created,
      author: authorView(byId.get(reply.author)),
    })),
  })
}))

toolsRouter.post('/community/:id/replies', requireUser, ah(async (req, res) => {
  const post = await pb.collection('community_posts').getOne(req.params.id).catch(() => null)
  if (!post) return res.status(404).json({ error: 'Post not found' })
  const body = String(req.body?.body || '').trim().slice(0, 2000)
  if (!body) return res.status(400).json({ error: 'Write a reply first.' })

  const reply = await pb.collection('community_replies').create({
    author: req.user.id,
    post: post.id,
    body,
  })
  await pb
    .collection('community_posts')
    .update(post.id, { replies_count: (post.replies_count || 0) + 1 })
  res.json({ item: { ...reply, author: authorView(req.user) } })
}))

toolsRouter.delete('/community/:id', requireUser, ah(async (req, res) => {
  const post = await pb.collection('community_posts').getOne(req.params.id).catch(() => null)
  if (!post) return res.status(404).json({ error: 'Post not found' })
  if (post.author !== req.user.id) return res.status(403).json({ error: 'You can only delete your own post.' })
  await pb.collection('community_posts').delete(post.id)
  res.json({ ok: true })
}))
