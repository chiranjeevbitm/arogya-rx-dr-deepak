import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Navigate, NavLink, Link, useLocation, useParams } from 'react-router-dom'
import { useSession, useMe } from './lib/session'
import Icon from './components/Icon'
import { Spinner } from './components/ui'
import { api } from './lib/api'
import Login from './pages/Login'
import Setup from './pages/Setup'
import Book from './pages/Book'

const Opd = lazy(() => import('./pages/Opd'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Patients = lazy(() => import('./pages/Patients'))
const RxView = lazy(() => import('./pages/RxView'))
const Appointments = lazy(() => import('./pages/Appointments'))
const Labs = lazy(() => import('./pages/Labs'))
const Slip = lazy(() => import('./pages/Slip'))
import { BILLING_ENABLED } from './lib/features'
const Billing = lazy(() => import('./pages/Billing'))
const Settings = lazy(() => import('./pages/Settings'))

export default function App() {
  const { me, loading } = useSession()
  const loc = useLocation()
  if (loc.pathname.startsWith('/book/')) return <Routes><Route path="/book/:slug" element={<Book />} /></Routes>
  if (loc.pathname === '/setup') return <Setup />
  if (loading) return <div className="center-page"><Spinner /></div>
  if (!me) return <Login />
  return <Shell>
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Navigate to="/opd" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/opd" element={<OpdOrDashboard />} />
        <Route path="/opd/slip/:visitId" element={<Slip />} />
        <Route path="/opd/:rxId" element={<Opd />} />
        <Route path="/consult/:rxId" element={<RedirectConsult />} />
        <Route path="/intake" element={<Navigate to="/schedule" replace />} />
        <Route path="/patients" element={<Patients />} />
        <Route path="/patients/:id" element={<Patients />} />
        <Route path="/rx/:id" element={<RxView />} />
        <Route path="/schedule" element={<Appointments />} />
        <Route path="/labs" element={<Labs />} />
        <Route path="/appointments" element={<Navigate to="/schedule" replace />} />
        <Route path="/billing" element={BILLING_ENABLED ? <Billing /> : <Navigate to="/opd" replace />} />
        <Route path="/settings/*" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  </Shell>
}

function Shell({ children }: { children: React.ReactNode }) {
  const me = useMe()
  const L = me.clinic.settings.letterhead
  // four everyday screens plus Settings; Home, Intake and the old "Ask" box now live inside them
  const nav = [
    { to: '/opd', n: 'rx', label: 'OPD & Rx', tab: true },
    { to: '/dashboard', n: 'chart', label: 'Dashboard', tab: true },
    { to: '/patients', n: 'users', label: 'Patients', tab: true },
    { to: '/schedule', n: 'cal', label: 'Schedule', tab: true },
    { to: '/labs', n: 'file', label: 'Lab reports', tab: false },
    ...(BILLING_ENABLED ? [{ to: '/billing', n: 'rupee', label: 'Billing', tab: true }] : []),
    { to: '/settings', n: 'gear', label: 'Settings', tab: false },
  ]
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('arx.rail') === '1' } catch { return false } })
  const toggle = () => setSlim(s => { const v = !s; try { localStorage.setItem('arx.rail', v ? '1' : '0') } catch { /* private mode */ } return v })
  // warm up the other screens and the medicine list while the doctor is busy, so every click after is instant
  useEffect(() => {
    const warm = () => { import('./pages/Opd'); import('./pages/Dashboard'); import('./pages/Patients'); import('./pages/Appointments'); import('./pages/Labs'); if (BILLING_ENABLED) import('./pages/Billing'); import('./pages/RxView'); import('./lib/medcat').then(m => m.loadCatalogue()).catch(() => {}) }
    const ric = (window as any).requestIdleCallback as undefined | ((f: () => void, o?: any) => number)
    if (ric) ric(warm, { timeout: 3000 }); else setTimeout(warm, 1500)
  }, [])
  // keep the database connection warm while the app is open, so the first "Call next patient" is not a cold start
  useEffect(() => {
    const ping = () => { if (document.visibilityState === 'visible') fetch('/api/health?db=1', { cache: 'no-store' }).catch(() => {}) }
    ping(); const t = setInterval(ping, 90_000); document.addEventListener('visibilitychange', ping)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping) }
  }, [])
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/' }
  return <div className={'shell' + (slim ? ' slim' : '')}>
    <aside className="rail no-print">
      <Link to="/" className="brand" title="Home"><span className="brand-mark">℞</span><span className="lbl"><b>{L.clinic_name_hi}</b><small>Arogya Rx</small></span></Link>
      {nav.map(x => <NavLink key={x.to} to={x.to} className={({ isActive }) => 'nav-a' + (isActive ? ' active' : '')} title={slim ? x.label : undefined} aria-label={x.label}><Icon n={x.n} /><span className="lbl">{x.label}</span></NavLink>)}
      <button type="button" className="rail-fab" onClick={toggle} title={slim ? 'Expand menu' : 'Collapse menu'} aria-label={slim ? 'Expand menu' : 'Collapse menu'} aria-pressed={slim}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path className="ghost" d="M16 6.5 10.5 12l5.5 5.5" /><path className="main" d="M14 6.5 8.5 12l5.5 5.5" /></svg>
      </button>
      <div className="rail-foot">
        <span className="avatar">{me.user.name.replace(/^Dr\.?\s*/i, '').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
        <span className="grow lbl"><b className="ellipsis" style={{ display: 'block' }}>{me.user.name}</b><span className="tiny muted">{me.user.role === 'doctor' ? 'Doctor' : me.user.role === 'reception' ? 'Reception' : 'Admin'}</span></span>
        <button className="icon-btn" onClick={logout} title="Log out" aria-label="Log out"><Icon n="out" /></button>
      </div>
    </aside>
    <main className="main">{children}</main>
    <nav className="tabbar no-print">{nav.filter(x => x.tab).map(x => <NavLink key={x.to} to={x.to} className={({ isActive }) => (isActive ? 'active' : '')}><Icon n={x.n} />{x.label}</NavLink>)}</nav>
  </div>
}

/** Old bookmarks of /opd?view=dashboard now go to the Dashboard page. */
function OpdOrDashboard() { const loc = useLocation(); return new URLSearchParams(loc.search).get('view') === 'dashboard' ? <Navigate to="/dashboard" replace /> : <Opd /> }

function RedirectConsult() { const { rxId } = useParams(); return <Navigate to={`/opd/${rxId}`} replace /> }
