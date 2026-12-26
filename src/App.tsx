import { TriangleAlert, Wrench } from 'lucide-react'
import React, { Component, ReactNode, Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { isMissingConfig, envUrl, envAnonKey } from './lib/supabase'

// Atomic Templates
import MainLayout from './components/templates/MainLayout/MainLayout'

// Pages
import Login from './pages/Login/Login'
import ResetPassword from './pages/Login/ResetPassword'
import ChangePassword from './pages/Login/ChangePassword'
const Team = lazy(() => import('./pages/Team/Team'))
import { callTeam } from './lib/pro'
const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard'))
const Businesses = lazy(() => import('./pages/Businesses/Businesses'))
const BusinessDetail = lazy(() => import('./pages/BusinessDetail/BusinessDetail'))
const Users = lazy(() => import('./pages/Users/Users'))
const Telemetry = lazy(() => import('./pages/Telemetry/Telemetry'))
const SyncHealth = lazy(() => import('./pages/SyncHealth/SyncHealth'))
const Billing = lazy(() => import('./pages/Billing/Billing'))
const ProShops = lazy(() => import('./pages/ProShops/ProShops'))
const ProNewBusiness = lazy(() => import('./pages/ProNewBusiness/ProNewBusiness'))
const ProShopDetail = lazy(() => import('./pages/ProShopDetail/ProShopDetail'))
import OldOsOr from './components/molecules/OldOsNotice'
const ProBusinesses = lazy(() => import('./pages/ProViews/ProBusinesses'))
const ProUsers = lazy(() => import('./pages/ProViews/ProUsers'))
const ProUsage = lazy(() => import('./pages/ProViews/ProUsage'))
const ProSiteHealth = lazy(() => import('./pages/ProViews/ProSiteHealth'))
const ProBillingAll = lazy(() => import('./pages/ProViews/ProBillingAll'))

// ─── Error Boundary ───────────────────────────────────────────────────────────

interface EBState { hasError: boolean; message: string }
class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { hasError: false, message: '' }
  static getDerivedStateFromError(err: Error): EBState {
    return { hasError: true, message: err.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base)' }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '14px', padding: '40px', maxWidth: '480px', textAlign: 'center' }}>
            <div className="empty-icon"><TriangleAlert size={22} aria-hidden /></div>
            <h2 style={{ color: 'var(--red)', fontSize: '18px', marginBottom: '8px' }}>Something went wrong</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>{this.state.message}</p>
            <button
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Missing Config Banner ───────────────────────────────────────────────────

// An old /businesses/:id link opens that Pro shop's page.
function ToProShop() {
  const { id } = useParams()
  return <Navigate to={`/pro/${id ?? ''}`} replace />
}

function MissingConfigBanner() {
  const currentUrl = envUrl || 'https://your-project.supabase.co'
  const currentKey = envAnonKey || 'your-anon-key-starting-with-eyJ'

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base)' }}>
      <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '14px', padding: '40px', maxWidth: '580px', textAlign: 'center' }}>
        <div className="empty-icon"><Wrench size={22} aria-hidden /></div>
        <h2 style={{ color: 'var(--text-primary)', fontSize: '20px', marginBottom: '8px' }}>Supabase Environment Variables Required</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.7, marginBottom: '16px' }}>
          Please configure your <code style={{ background: 'var(--bg-elevated)', padding: '2px 6px', borderRadius: '4px', color: 'var(--purple-main)' }}>.env.local</code> file in the project root:
        </p>
        <pre style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', textAlign: 'left', fontSize: '12px', color: 'var(--cyan)', overflowX: 'auto', marginBottom: '16px' }}>
{`VITE_SUPABASE_URL=${currentUrl}
VITE_SUPABASE_ANON_KEY=${currentKey}`}
        </pre>
      </div>
    </div>
  )
}

// ─── Protected Layout (Atomic MainLayout Wrapper) ─────────────────────────────

function ProtectedLayout() {
  const { session, isSuperAdmin, checking: checkingAuth } = useAuth()
  // Once you are let in, a later check never swaps the page for the spinner (that would throw away the page and what you typed).
  const checking = checkingAuth && !isSuperAdmin
  const location = useLocation()
  const navigate = useNavigate()
  // Someone added from the Team page signs in with a one-time password and must choose their own before anything else.
  const [mustChange, setMustChange] = useState<boolean | null>(null)
  const email = session?.user?.email
  useEffect(() => {
    if (!email || !isSuperAdmin) return
    let live = true
    void callTeam<{ must_change_password: boolean }>({ op: 'me' }).then(r => { if (live) setMustChange(r.ok ? r.data.must_change_password : false) })
    return () => { live = false }
  }, [email, isSuperAdmin])

  if (checking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base)', flexDirection: 'column', gap: '16px' }}>
        <div className="spinner" />
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Verifying super-admin credentials…</p>
      </div>
    )
  }

  if (!session || !isSuperAdmin) {
    return <Navigate to="/login" replace />
  }

  if (mustChange) return <ChangePassword firstTime onDone={() => setMustChange(false)} />
  if (location.pathname === '/password') return <ChangePassword firstTime={false} onDone={() => navigate('/')} />

  return (
    <MainLayout>
      {/* Each page loads on first visit, so the panel opens fast; the charts library only loads on a customer's page. */}
      <Suspense fallback={<div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><div className="spinner" /></div>}>
      <Routes>
        <Route path="/"               element={<Dashboard />} />
        <Route path="/businesses"     element={<OldOsOr pro={<ProBusinesses />}><Businesses /></OldOsOr>} />
        <Route path="/businesses/:id" element={<OldOsOr pro={<ToProShop />}><BusinessDetail /></OldOsOr>} />
        <Route path="/users"          element={<OldOsOr pro={<ProUsers />}><Users /></OldOsOr>} />
        <Route path="/telemetry"      element={<OldOsOr pro={<ProUsage />}><Telemetry /></OldOsOr>} />
        <Route path="/sync"           element={<OldOsOr pro={<ProSiteHealth />}><SyncHealth /></OldOsOr>} />
        <Route path="/billing"        element={<OldOsOr pro={<ProBillingAll />}><Billing /></OldOsOr>} />
        <Route path="/pro"            element={<ProShops />} />
        <Route path="/pro/new"        element={<ProNewBusiness />} />
        <Route path="/pro/:id"        element={<ProShopDetail />} />
        <Route path="/team"           element={<Team />} />
        <Route path="*"               element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </MainLayout>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────

export default function App() {
  const { session, isSuperAdmin, checking, recovering } = useAuth()

  if (isMissingConfig) return <MissingConfigBanner />
  if (recovering) return <ResetPassword />

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              !checking && session && isSuperAdmin
                ? <Navigate to="/" replace />
                : <Login />
            }
          />
          <Route path="/*" element={<ProtectedLayout />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
