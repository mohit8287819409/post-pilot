import fs from 'node:fs'

const p = 'C:/Users/dinesh/Downloads/vedio uploder/client/src/pages/Agent.jsx'
let content = fs.readFileSync(p, 'utf8')

// 1. Add onApprove prop to RunCard
const oldRunCardSig = "function RunCard({ run }) {"
const newRunCardSig = "function RunCard({ run, onApprove }) {"

if (content.includes(oldRunCardSig)) {
  content = content.replace(oldRunCardSig, newRunCardSig)
  console.log('RunCard signature updated')
} else {
  console.log('RunCard signature not found')
}

// 2. Add approve button in RunCard body - after the publish links section
// Find: {results.length > 0 ? (...) : run.remote_url ? (...) : null}
// Then add approve button after that block
const oldPublishBlock = `          {run.remote_url ? (
            <a className="btn small" href={run.remote_url} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> Open published post <ExternalLink size={13} />
            </a>
          ) : null}`

const newPublishBlock = `          {run.remote_url ? (
            <a className="btn small" href={run.remote_url} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> Open published post <ExternalLink size={13} />
            </a>
          ) : null}

          {run.status === 'preview' && onApprove && (
            <button
              className="btn"
              onClick={() => onApprove(run.id)}
              disabled={run.status === 'running'}
            >
              <Rocket size={15} /> Approve & Publish
            </button>
          )}`

if (content.includes(oldPublishBlock)) {
  content = content.replace(oldPublishBlock, newPublishBlock)
  console.log('Approve button added to RunCard')
} else {
  console.log('Publish block not found')
}

// 3. Pass onApprove to RunCard in the runs mapping
const oldRunCardUsage = "{runs.map((run) => (\n              <RunCard key={run.id} run={run} />\n            ))}"
const newRunCardUsage = "{runs.map((run) => (\n              <RunCard key={run.id} run={run} onApprove={approveRun} />\n            ))}"

if (content.includes(oldRunCardUsage)) {
  content = content.replace(oldRunCardUsage, newRunCardUsage)
  console.log('RunCard usage updated with onApprove')
} else {
  console.log('RunCard usage pattern not found, trying alternate...')
  // Try alternate formatting
  const altOld = "{runs.map((run) => (\n              <RunCard key={run.id} run={run} />\n            ))}"
  console.log('Looking for:', JSON.stringify(altOld))
}

// 4. Add approveRun function - add after scheduleNext function
const oldScheduleNextEnd = `    } finally {
      setScheduling(false)
    }
  }

  function pickTopic(idea, category = activeTopicCategory) {`

const newScheduleNextEnd = `    } finally {
      setScheduling(false)
    }
  }

  async function approveRun(runId) {
    if (!runId) return
    try {
      const res = await api(\`/agent/approve/\${runId}\`, { method: 'POST' })
      toast.success(res.run?.status === 'published' ? 'Video approved and published!' : 'Approval processed')
      await loadRuns()
      await loadBilling()
    } catch (err) {
      toast.error(err.message || 'Approval failed')
    }
  }

  function pickTopic(idea, category = activeTopicCategory) {`

if (content.includes(oldScheduleNextEnd)) {
  content = content.replace(oldScheduleNextEnd, newScheduleNextEnd)
  console.log('approveRun function added')
} else {
  console.log('scheduleNext end pattern not found')
}

fs.writeFileSync(p, content, 'utf8')
console.log('CLIENT UPDATE COMPLETE')
