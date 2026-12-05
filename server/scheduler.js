import { pb } from './pb.js'
import { processPost } from './publish.js'
import { buildAnalysis, isRunning, runAgent, scheduleNextRun } from './agent/pilot.js'
import { creativeFromSettings } from './agent/options.js'
import { getBillingState } from './plans.js'

let timer = null
let running = false
let agentTimer = null

async function tick() {
  if (running) return
  running = true
  try {
    const due = await pb.collection('posts').getFullList({
      filter: 'status = "scheduled" && scheduled_at != "" && scheduled_at <= @now',
      sort: 'scheduled_at',
    })
    for (const post of due) {
      try {
        await pb.collection('posts').update(post.id, { status: 'publishing' })
        await processPost(post.id)
      } catch (err) {
        console.error('[scheduler]', post.id, err.message)
        await pb
          .collection('posts')
          .update(post.id, { status: 'failed', last_error: err.message })
          .catch(() => {})
      }
    }
  } catch (err) {
    console.error('[scheduler]', err.message)
  } finally {
    running = false
  }
}

export function startScheduler() {
  if (timer) return
  timer = setInterval(tick, 20_000)
  setTimeout(tick, 3_000)
  console.log('[scheduler] watching scheduled posts every 20s')

  agentTimer = setInterval(agentTick, 5 * 60 * 1000)
  setTimeout(agentTick, 20_000)
  console.log('[agent] autopilot watching every 5 minutes')
}

/**
 * Auto Pilot: when enabled, the agent analyses the channel, picks a trending
 * topic, makes the video and uploads it at the best slot — on its own.
 */
async function agentTick() {
  try {
    const settings = await pb.collection('agent_settings').getFullList({
      filter: 'enabled = true',
    })
    for (const setting of settings) {
      if (isRunning(setting.user)) continue

      const user = await pb.collection('users').getOne(setting.user).catch(() => null)
      if (!user) continue
      const billing = await getBillingState(user)
      if (!billing.plan.limits.autopilot && !billing.admin) continue
      if (!billing.withinQuota) continue

      const dayStart = new Date()
      dayStart.setUTCHours(0, 0, 0, 0)
      const runsToday = await pb.collection('agent_runs').getFullList({
        filter: pb.filter('user = {:user} && created >= {:today}', {
          user: setting.user,
          today: dayStart.toISOString(),
        }),
      })
      const limit = Math.min(
        setting.max_per_day || 1,
        Math.max(1, billing.plan.limits.maxPerDay || 1),
      )
      if (runsToday.filter((r) => r.status === 'published').length >= limit) continue

      const nextAt = setting.next_run_at ? new Date(setting.next_run_at).getTime() : 0
      if (nextAt && nextAt > Date.now()) continue

      try {
        const analysis = await buildAnalysis(setting.user, {
          niche: setting.niche,
          region: setting.region || 'IN',
        })
        await scheduleNextRun(setting.user, analysis)
        console.log(`[agent] starting autopilot run for user ${setting.user}`)

        runAgent({
          userId: setting.user,
          visibility: setting.visibility || 'public',
          analysis,
          options: creativeFromSettings(setting),
          platforms: Array.isArray(setting.target_platforms) && setting.target_platforms.length
            ? setting.target_platforms
            : ['youtube'],
          topicCategory: setting.topic_category || '',
        })
          .then(async () => {
            await pb
              .collection('agent_settings')
              .update(setting.id, { last_run_at: new Date().toISOString() })
          })
          .catch((err) => console.error('[agent]', err))
      } catch (err) {
        console.error('[agent]', setting.user, err.message)
      }
    }
  } catch (err) {
    console.error('[agent]', err.message)
  }
}
