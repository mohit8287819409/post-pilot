import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarClock, Clock3, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { Badge, PageLoader } from '../../components/UI'

export default function BestTimeTool() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)

  useEffect(() => {
    api('/tools/best-times')
      .then(setData)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <PageLoader label="Crunching your schedule…" />

  return (
    <div className="tool-page">
      <div className="page-head">
        <div>
          <h1>Best time to post</h1>
          <p>Suggested slots based on your own publishing history and platform benchmarks.</p>
        </div>
        <Badge tone={data?.sampleSize >= 3 ? 'good' : 'muted'} dot>
          {data?.provider === 'your history' ? 'Based on your posts' : 'Benchmark slots'}
        </Badge>
      </div>

      <div className="tool-split">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <Sparkles size={13} /> Recommended slots
              </span>
              <h2>Next 7 days</h2>
            </div>
            <Badge tone="muted">{data?.timezone}</Badge>
          </div>

          <div className="slot-list">
            {data?.top?.map((slot) => (
              <div key={slot.iso} className="slot">
                <span className="slot-icon">
                  <Clock3 size={16} />
                </span>
                <div>
                  <b>{slot.local}</b>
                  <span>{slot.day}</span>
                </div>
                <span className="slot-score">score {slot.score}</span>
              </div>
            ))}
          </div>

          <div className="form-actions">
            <button
              className="btn"
              onClick={() => navigate(`/app/compose?text=${encodeURIComponent('Fresh post — ')}`)}
            >
              <ArrowRight size={17} /> Create a post now
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="card-kicker">
                <CalendarClock size={13} /> Your signal
              </span>
              <h2>What we know</h2>
            </div>
          </div>

          <div className="kv-list">
            <div className="kv">
              <span>Published posts analysed</span>
              <b>{data?.sampleSize ?? 0}</b>
            </div>
            <div className="kv">
              <span>Time zone</span>
              <b>{data?.timezone}</b>
            </div>
            <div className="kv">
              <span>Platforms used</span>
              <b>
                {Object.keys(data?.platforms || {}).length
                  ? Object.keys(data.platforms).join(', ')
                  : 'none yet'}
              </b>
            </div>
          </div>

          {data?.bestHours?.length > 0 && (
            <div className="stack">
              <b>Your best hours so far</b>
              <div className="tag-cloud">
                {data.bestHours.map((item) => (
                  <span key={item.hour} className="tag-chip">
                    {item.hour}:00 · {item.count} post{item.count === 1 ? '' : 's'}
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="muted">
            Publish a few more posts and this tool switches from generic benchmarks to your own audience
            pattern.
          </p>
        </section>
      </div>
    </div>
  )
}
