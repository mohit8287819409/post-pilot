import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/server/routes/agent.js'
let content = fs.readFileSync(p, 'utf8')

const oldStart = "agentRouter.post('/run', requireUser, ah(async (req, res) => {"
const idx = content.indexOf(oldStart)
if (idx === -1) {
  console.log('RUN ROUTE NOT FOUND')
  process.exit(1)
}

// Find the end of the run route: the closing "}))\n" before "/runs" route
const runsRouteMarker = "\nagentRouter.get('/runs'"
const runsIdx = content.indexOf(runsRouteMarker, idx)
if (runsIdx === -1) {
  console.log('RUNS ROUTE MARKER NOT FOUND')
  process.exit(1)
}

const oldRoute = content.slice(idx, runsIdx)

const newRoute = `agentRouter.post('/run', requireUser, ah(async (req, res) => {
  if (isRunning(req.user.id)) {
    return res.status(409).json({ error: 'An agent run is already in progress.' })
  }

  const billing = await billingForUser(req.user.id)
  if (!billing.withinQuota) {
    return res.status(402).json({
      error: \\\`Your \${billing.plan.name} plan has used all \${billing.usage.limit} AI videos this month. Upgrade to keep creating.\\\`,
      code: 'QUOTA_REACHED',
      billing,
    })
  }

  const settings = await settingsFor(req.user.id)
  const instruction = String(req.body?.instruction || '').slice(0, 500)
  const visibility = ['public', 'private', 'unlisted'].includes(req.body?.visibility)
    ? req.body.visibility
    : settings.visibility || 'public'
  const publish = req.body?.publish !== false
  const productionMode = req.body?.productionMode === true
  const creative = creativeFromSettings(settings, req.body || {})
  if (creative.visualMode === 'cartoon' && !cartoonAllowed(billing)) {
    return res.status(403).json({
      error: 'AI cartoon videos are available on Creator and Studio plans.',
      code: 'PLAN_REQUIRED',
      plan: billing.planId,
    })
  }
  const platforms = cleanPlatforms(
    Array.isArray(req.body?.platforms) ? req.body.platforms : settings.target_platforms,
  )
  const topicCategory = TOPIC_LIBRARY.some(
    (category) => category.id === (req.body?.topic_category ?? settings.topic_category),
  )
    ? req.body?.topic_category ?? settings.topic_category
    : ''

  const run = await pb.collection('agent_runs').create({
    user: req.user.id,
    status: 'queued',
    instruction,
    visibility,
    creative,
    platforms,
    log: ['Queued…'],
  })

  // Fire and forget: the agent keeps working in the background.
  // When productionMode is on, the pipeline stops at 'preview' for user
  // approval before publishing. A separate POST /agent/approve/:runId
  // publishes the preview.
  runAgent({
    userId: req.user.id,
    instruction,
    visibility,
    publish: productionMode ? false : publish,
    runId: run.id,
    options: creative,
    platforms,
    topicCategory,
    productionMode,
  })
    .then(async (finished) => {
      await pb.collection('agent_settings').update(settings.id, {
        last_run_at: new Date().toISOString(),
      })
      return finished
    })
    .catch((err) => console.error('[agent]', err))

  res.json({ run, queued: true, creative, platforms, productionMode, awaitingApproval: productionMode }))
}))

/**
 * Approve a preview run and publish it to the selected platforms.
 * Requires Creator/Studio plan for cartoon videos.
 */
agentRouter.post('/approve/:runId', requireUser, ah(async (req, res) => {
  const run = await pb.collection('agent_runs').getOne(req.params.runId).catch(() => null)
  if (!run || run.user !== req.user.id) return res.status(404).json({ error: 'Run not found' })
  if (run.status !== 'preview') {
    return res.status(400).json({ error: 'Only preview runs can be approved for publishing.' })
  }

  const billing = await billingForUser(req.user.id)
  const creative = run.creative || {}
  if (creative.visualMode === 'cartoon' && !cartoonAllowed(billing)) {
    return res.status(403).json({
      error: 'AI cartoon videos are available on Creator and Studio plans.',
      code: 'PLAN_REQUIRED',
      plan: billing.planId,
    })
  })

  const { runProductionPipeline } = await import('../agent/productionPipeline.js')

  const finished = await runProductionPipeline({
    userId: req.user.id,
    instruction: run.instruction,
    visibility: run.visibility,
    publish: true,
    platforms: run.platforms || ['youtube'],
    runId: run.id,
    options: creative,
  })

  res.json({
    run: {
      id: finished.id,
      status: finished.status,
      title: finished.title,
      remote_url: finished.remote_url,
      error: finished.error,
    },
  })
}))

`

content = content.slice(0, idx) + newRoute + content.slice(runsIdx)
fs.writeFileSync(p, content, 'utf8')
console.log('RUN ROUTE REPLACED SUCCESSFULLY')
