import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { AppShell } from './components/AppShell'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Compose from './pages/Compose'
import CalendarPage from './pages/Calendar'
import Posts from './pages/Posts'
import Accounts from './pages/Accounts'
import Tools from './pages/Tools'
import AgentPage from './pages/Agent'
import Pricing from './pages/Pricing'
import Admin from './pages/Admin'
import ShortsTool from './pages/tools/Shorts'
import CaptionsTool from './pages/tools/Captions'
import CarouselTool from './pages/tools/Carousel'
import CommunityTool from './pages/tools/Community'
import BestTimeTool from './pages/tools/BestTime'
import SettingsPage from './pages/Settings'
import NotFound from './pages/NotFound'
import { PageLoader } from './components/UI'

function Protected({ children }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Checking your session…" />
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function GuestOnly({ children }) {
  const { isAuthenticated, loading } = useAuth()
  if (loading) return <PageLoader label="Loading…" />
  if (isAuthenticated) return <Navigate to="/app" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/login"
        element={
          <GuestOnly>
            <Login />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <Register />
          </GuestOnly>
        }
      />
      <Route
        path="/app"
        element={
          <Protected>
            <AppShell />
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="compose" element={<Compose />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="posts" element={<Posts />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="agent" element={<AgentPage />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="admin" element={<Admin />} />
        <Route path="tools" element={<Tools />} />
        <Route path="tools/shorts" element={<ShortsTool />} />
        <Route path="tools/captions" element={<CaptionsTool />} />
        <Route path="tools/carousel" element={<CarouselTool />} />
        <Route path="tools/community" element={<CommunityTool />} />
        <Route path="tools/best-time" element={<BestTimeTool />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
