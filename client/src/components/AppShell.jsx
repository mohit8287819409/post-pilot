import { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  Bot,
  CalendarDays,
  ChevronDown,
  CreditCard,
  Shield,
  LayoutDashboard,
  LogOut,
  Menu,
  PenSquare,
  Plus,
  Search,
  Send,
  Settings,
  WalletCards,
  Wrench,
  X,
} from 'lucide-react'
import { Logo } from './Brand'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'

const NAV = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/agent', label: 'Auto Pilot', icon: Bot },
  { to: '/app/compose', label: 'Create post', icon: PenSquare },
  { to: '/app/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/app/posts', label: 'Posts', icon: Send, badge: 'posts' },
  { to: '/app/accounts', label: 'Accounts', icon: WalletCards, badge: 'accounts' },
  { to: '/app/tools', label: 'Tools', icon: Wrench },
  { to: '/app/pricing', label: 'Plans & billing', icon: CreditCard },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

const TITLES = {
  '/app': 'Dashboard',
  '/app/agent': 'Auto Pilot',
  '/app/compose': 'Create post',
  '/app/calendar': 'Calendar',
  '/app/posts': 'Posts',
  '/app/accounts': 'Accounts',
  '/app/pricing': 'Plans & billing',
  '/app/tools': 'Tools',
  '/app/tools/shorts': 'Shorts maker',
  '/app/tools/captions': 'AI captions',
  '/app/tools/carousel': 'Carousel maker',
  '/app/tools/community': 'Creator community',
  '/app/tools/best-time': 'Best time to post',
  '/app/settings': 'Settings',
}

const ShellContext = createContext({ stats: null })
export const useShell = () => useContext(ShellContext)

function initials(name, email) {
  const source = name || email || 'P'
  return source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function AppShell() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [stats, setStats] = useState(null)
  const [billing, setBilling] = useState(null)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    let alive = true
    const load = () => {
      api('/me')
        .then((data) => {
          if (!alive) return
          setStats(data.stats)
          setBilling(data.billing || null)
        })
        .catch(() => {})
    }
    load()
    window.addEventListener('postpilot:billing', load)
    return () => {
      alive = false
      window.removeEventListener('postpilot:billing', load)
    }
  }, [location.pathname])

  const title = TITLES[location.pathname] || 'PostPilot'

  return (
    <ShellContext.Provider value={{ stats }}>
      <div className="shell">
        {open && <button className="side-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
        <aside className={`side ${open ? 'is-open' : ''}`}>
          <div className="side-head">
            <Link to="/app" className="side-brand">
              <Logo size={40} />
            </Link>
            <button className="icon-btn side-close" onClick={() => setOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>

          <Link to="/app/compose" className="btn side-new">
            <Plus size={18} strokeWidth={3} /> New post
          </Link>

          <nav className="nav">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <item.icon size={19} strokeWidth={2.4} />
                <span>{item.label}</span>
                {item.badge === 'posts' && stats?.scheduled > 0 && (
                  <span className="nav-badge">{stats.scheduled}</span>
                )}
                {item.badge === 'accounts' && stats?.accounts > 0 && (
                  <span className="nav-count">{stats.accounts}</span>
                )}
              </NavLink>
            ))}
            {user?.is_admin && (
              <NavLink to="/app/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Shield size={19} strokeWidth={2.4} />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>

          <div className={`side-pro ${billing?.planId && billing.planId !== 'free' ? 'is-paid' : ''}`}>
            <div className="side-pro-art">{billing?.usage?.videos ?? 0}</div>
            <div>
              <b>{billing?.plan?.name || 'Starter'} plan</b>
              <span>
                {billing ? `${billing.usage?.videos || 0}/${billing.usage?.limit || 0} AI videos this month` : 'Loading usage…'}
              </span>
            </div>
            <Link to="/app/pricing" className="side-pro-link">
              {billing?.planId === 'free' ? 'Upgrade plan →' : 'Manage plan →'}
            </Link>
          </div>

          <div className="side-user">
            <span className="avatar">{initials(user?.name, user?.email)}</span>
            <div className="side-user-txt">
              <b>{user?.name || 'Creator'}</b>
              <span>{user?.email}</span>
            </div>
            <button
              className="icon-btn"
              title="Log out"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-left">
              <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
                <Menu size={20} />
              </button>
              <h1 className="page-title">{title}</h1>
              <span className="demo-pill live">Live mode</span>
            </div>
            <div className="topbar-right">
              <div className="top-search">
                <Search size={16} />
                <input placeholder="Search posts…" aria-label="Search" />
                <kbd>⌘K</kbd>
              </div>
              <button className="icon-btn" title="Notifications">
                <Bell size={18} />
                <span className="dot" />
              </button>
              <Link to="/app/settings" className="top-user">
                <span className="avatar sm">{initials(user?.name, user?.email)}</span>
                <ChevronDown size={14} />
              </Link>
            </div>
          </header>

          <main className="page">
            <Outlet />
          </main>
        </div>
      </div>
    </ShellContext.Provider>
  )
}
