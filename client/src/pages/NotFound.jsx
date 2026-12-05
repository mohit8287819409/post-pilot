import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '../components/Brand'

export default function NotFound() {
  return (
    <div className="notfound">
      <Logo size={54} />
      <span className="notfound-code">404</span>
      <h1>This page went off-schedule.</h1>
      <p>The link you opened does not exist — but your drafts are safe.</p>
      <Link to="/app" className="btn">
        <ArrowLeft size={16} /> Back to dashboard
      </Link>
    </div>
  )
}
