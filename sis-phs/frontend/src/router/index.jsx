import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Suspense, useEffect, useState } from 'react'

import {
  clearAuthSession,
  getAuthSession,
  getBearerToken,
  getCurrentRole,
  isAuthenticated as checkIsAuthenticated,
  mapMeResponse,
  saveAuthSession,
  subscribeAuthChange,
} from '../services/auth'
import { canAccessRoute, getRoleHomePath } from '../modules/navigation/config'
import { apiRequest } from '../services/api'
import { AppErrorBoundary } from '../components/AppErrorBoundary'
import { lazyWithRetry } from '../utils/lazyWithRetry'

const isAuthenticated = () => checkIsAuthenticated()
const getUserRole = () => getCurrentRole()

// Layout
import { AdminLayout } from '../layout/AdminLayout'

// Base Lazy Loaded Modules
const LandingPage = lazyWithRetry(() => import('../modules/landing/LandingPage'))
const LoginPage = lazyWithRetry(() => import('../modules/auth/LoginPage').then(m => ({ default: m.default })))
const DashboardSurveyor = lazyWithRetry(() => import('../modules/dashboard/DashboardSurveyor').then(m => ({ default: m.default })))
const WizardForm = lazyWithRetry(() => import('../modules/surveys/WizardForm').then(m => ({ default: m.default })))

// Surveyor Lazy Pages
const DraftSurveys = lazyWithRetry(() => import('../modules/surveys/DraftSurveys'))
const HistorySurveys = lazyWithRetry(() => import('../modules/surveys/HistorySurveys'))
const SurveySummary = lazyWithRetry(() => import('../modules/surveys/SurveySummary'))
const InterventionSchedule = lazyWithRetry(() => import('../modules/interventions/InterventionSchedule'))
const WilayahBinaan = lazyWithRetry(() => import('../modules/profile/WilayahBinaan'))
const ProfileKader = lazyWithRetry(() => import('../modules/profile/ProfileKader'))
const DashboardAdmin = lazyWithRetry(() => import('../modules/dashboard/DashboardAdmin'))
const ReportDesa = lazyWithRetry(() => import('../modules/reports/ReportDesa'))
const ReportAggregate = lazyWithRetry(() => import('../modules/reports/ReportAggregate'))
const ReportRankings = lazyWithRetry(() => import('../modules/reports/ReportRankings'))

// Admin Lazy Pages
const SurveyDatabase = lazyWithRetry(() => import('../modules/surveys/SurveyDatabase'))
const InterventionMonitoring = lazyWithRetry(() => import('../modules/interventions/InterventionMonitoring'))
const MasterQuestions = lazyWithRetry(() => import('../modules/master/MasterQuestions'))
const MasterScoring = lazyWithRetry(() => import('../modules/master/MasterScoring'))
const MasterRegions = lazyWithRetry(() => import('../modules/master/MasterRegions'))
const MasterFaskes = lazyWithRetry(() => import('../modules/master/MasterFaskes'))
const UserKader = lazyWithRetry(() => import('../modules/users/UserKader'))
const UserAdmin = lazyWithRetry(() => import('../modules/users/UserAdmin'))
const ReportIKS = lazyWithRetry(() => import('../modules/reports/ReportIKS'))
const ReportSurveyProgress = lazyWithRetry(() => import('../modules/reports/ReportSurveyProgress'))
const ReportSurveyIndicators = lazyWithRetry(() => import('../modules/reports/ReportSurveyIndicators'))
const ReportPHSKabupaten = lazyWithRetry(() => import('../modules/reports/ReportPHSKabupaten'))
const SystemSettings = lazyWithRetry(() => import('../modules/settings/SystemSettings'))
const MasterRoleMenu = lazyWithRetry(() => import('../modules/settings/MasterRoleMenu'))
const AuditLogs = lazyWithRetry(() => import('../modules/settings/AuditLogs'))

function ProtectedRoute({ children, allowedRoles }) {
  const location = useLocation()

  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }

  const role = getUserRole()
  const currentPath = location.pathname || window.location.pathname
  const session = getAuthSession()
  const hasMenuTree = (session?.user?.menu_tree || []).length > 0

  if (currentPath && hasMenuTree && !canAccessRoute(currentPath, session)) {
    return <Navigate to={getRoleHomePath(role, session)} replace />
  }

  if (!hasMenuTree && allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={getRoleHomePath(role)} replace />
  }

  return children
}

function LegacyRedirect() {
  return <Navigate to={getRoleHomePath(getUserRole())} replace />
}

function RoleRoute({ path, element, title, allowedRoles }) {
  return (
    <Route path={path} element={
      <ProtectedRoute allowedRoles={allowedRoles}>
        <AdminLayout title={title}>{element}</AdminLayout>
      </ProtectedRoute>
    } />
  )
}

function RoleBasedReportsRedirect() {
  const role = getUserRole()
  if (role === 'puskesmas') return <Navigate to="/puskesmas/reports/desa" replace />
  if (role === 'dinkes') return <Navigate to="/dinkes/reports/aggregate" replace />
  if (role === 'admin') return <Navigate to="/admin/reports/survey-progress" replace />
  return <Navigate to={getRoleHomePath(role)} replace />
}

export function AppRouter() {
  const [authState, setAuthState] = useState(() => ({
    authenticated: isAuthenticated(),
    version: 0,
  }))

  useEffect(() => {
    const unsubscribe = subscribeAuthChange(() => {
      setAuthState((current) => ({
        authenticated: isAuthenticated(),
        version: current.version + 1,
      }))
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    let alive = true

    const bootstrapAuth = async () => {
      if (!authState.authenticated) return

      const session = getAuthSession()
      const token = getBearerToken()
      if (!session?.token || !token) return

      try {
        const response = await apiRequest('/auth/me')
        if (!alive) return

        const mappedUser = mapMeResponse(response)
        saveAuthSession({
          token: session.token,
          expires_at: response?.token_expires_at || session?.expires_at,
          user: {
            ...response,
            ...mappedUser,
          },
        })
      } catch {
        // Auth cleanup is handled centrally by apiRequest.
      }
    }

    bootstrapAuth()

    return () => {
      alive = false
    }
  }, [authState.authenticated])

  // Proactive session timeout: timer + tab visibility check
  useEffect(() => {
    if (!authState.authenticated) return

    const checkExpiration = () => {
      const session = getAuthSession()
      if (!session) {
        if (window.location.pathname !== '/login') {
          window.location.replace('/login?reason=expired')
        }
        return
      }

      const expiresAt = session?.expires_at || session?.user?.token_expires_at
      if (expiresAt) {
        const remaining = new Date(expiresAt).getTime() - Date.now()
        if (remaining <= 0) {
          clearAuthSession()
          if (window.location.pathname !== '/login') {
            window.location.replace('/login?reason=expired')
          }
        }
      }
    }

    const session = getAuthSession()
    const expiresAt = session?.expires_at || session?.user?.token_expires_at
    let timerId = null

    if (expiresAt) {
      const remainingMs = Math.max(0, new Date(expiresAt).getTime() - Date.now())
      timerId = setTimeout(() => {
        clearAuthSession()
        if (window.location.pathname !== '/login') {
          window.location.replace('/login?reason=expired')
        }
      }, remainingMs)
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkExpiration()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)

    return () => {
      if (timerId) clearTimeout(timerId)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
    }
  }, [authState.authenticated, authState.version])

  return (
    <AppErrorBoundary>
      <Suspense fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
          <div className="w-12 h-12 rounded-full border-4 border-[#115e59]/20 border-t-[#115e59] animate-spin"></div>
        </div>
      }>
        <Routes>
          <Route path="/login" element={authState.authenticated ? <Navigate to={getRoleHomePath(getUserRole())} replace /> : <LoginPage />} />
        
        {RoleRoute({ path: "/kader/dashboard", element: <DashboardSurveyor />, title: "Dashboard Kader", allowedRoles: ['kader', 'admin'] })}
        {RoleRoute({ path: "/kader/surveys/new", element: <WizardForm />, title: "Mulai Survei Baru", allowedRoles: ['kader', 'admin', 'puskesmas'] })}
        {RoleRoute({ path: "/kader/surveys/drafts", element: <DraftSurveys />, title: "Draft Survei", allowedRoles: ['kader', 'admin', 'puskesmas'] })}
        {RoleRoute({ path: "/kader/surveys/history", element: <HistorySurveys />, title: "Riwayat Survei Saya", allowedRoles: ['kader', 'admin', 'puskesmas'] })}
        {RoleRoute({ path: "/kader/surveys/summary/:id", element: <SurveySummary />, title: "Ringkasan Survei", allowedRoles: ['kader', 'admin', 'puskesmas'] })}
        {RoleRoute({ path: "/kader/interventions/schedule", element: <InterventionSchedule />, title: "Jadwal Intervensi", allowedRoles: ['kader', 'admin'] })}
        <Route path="/kader/interventions/log" element={<Navigate to="/kader/interventions/schedule?tab=riwayat" replace />} />
        {RoleRoute({ path: "/kader/profile/wilayah", element: <WilayahBinaan />, title: "Wilayah Binaan", allowedRoles: ['kader', 'admin'] })}
        {RoleRoute({ path: "/kader/profile/account", element: <ProfileKader />, title: "Pengaturan Akun" })}

        <Route path="/puskesmas/dashboard" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/puskesmas/surveys/verification" element={<Navigate to="/puskesmas/surveys/database" replace />} />
        {RoleRoute({ path: "/puskesmas/surveys/database", element: <SurveyDatabase />, title: "Database Survei", allowedRoles: ['puskesmas', 'admin'] })}
        {RoleRoute({ path: "/puskesmas/surveys/new", element: <WizardForm />, title: "Mulai Survei Baru", allowedRoles: ['puskesmas', 'admin'] })}
        <Route path="/puskesmas/surveys/drafts" element={<Navigate to="/kader/surveys/drafts" replace />} />
        <Route path="/puskesmas/surveys/history" element={<Navigate to="/kader/surveys/history" replace />} />
        {RoleRoute({ path: "/puskesmas/interventions", element: <InterventionMonitoring />, title: "Pantauan Intervensi", allowedRoles: ['puskesmas', 'admin'] })}
        {RoleRoute({ path: "/puskesmas/reports/desa", element: <ReportDesa />, title: "Laporan Capaian Desa", allowedRoles: ['puskesmas', 'admin'] })}
        {RoleRoute({ path: "/puskesmas/users/kader", element: <UserKader />, title: "Kader Wilayah", allowedRoles: ['puskesmas', 'admin'] })}

        <Route path="/dinkes/dashboard" element={<Navigate to="/admin/dashboard" replace />} />
        {RoleRoute({ path: "/dinkes/surveys/database", element: <SurveyDatabase />, title: "Database & Validasi Survei", allowedRoles: ['dinkes', 'admin'] })}
        {RoleRoute({ path: "/dinkes/reports/aggregate", element: <ReportAggregate />, title: "Laporan Agregat Wilayah", allowedRoles: ['dinkes', 'admin'] })}
        {RoleRoute({ path: "/dinkes/reports/rankings", element: <ReportRankings />, title: "Ranking Puskesmas", allowedRoles: ['dinkes', 'admin'] })}

        {RoleRoute({ path: "/admin/dashboard", element: <DashboardAdmin />, title: "Dashboard", allowedRoles: ['admin', 'dinkes', 'puskesmas', 'analis'] })}
        <Route path="/admin/surveys/validation" element={<Navigate to="/admin/surveys/database" replace />} />
        {RoleRoute({ path: "/admin/surveys/database", element: <SurveyDatabase />, title: "Database Survei", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/surveys/new", element: <WizardForm />, title: "Mulai Survei Baru", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/surveys/interventions", element: <InterventionMonitoring />, title: "Monitoring Intervensi", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/master/questions", element: <MasterQuestions />, title: "Kuesioner Survei", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/master/scoring", element: <MasterScoring />, title: "Matriks & Algoritma Skoring", allowedRoles: ['admin', 'dinkes', 'analis', 'auditor'] })}
        {RoleRoute({ path: "/admin/master/regions", element: <MasterRegions />, title: "Master Wilayah", allowedRoles: ['admin', 'dinkes', 'puskesmas'] })}
        {RoleRoute({ path: "/admin/master/faskes", element: <MasterFaskes />, title: "Fasilitas Kesehatan", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/users/kader", element: <UserKader />, title: "Pengguna Kader", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/users/admin", element: <UserAdmin />, title: "Admin Internal", allowedRoles: ['admin'] })}
        <Route path="/admin/reports" element={<Navigate to="/admin/reports/survey-progress" replace />} />
        {RoleRoute({ path: "/admin/reports/survey-progress", element: <ReportSurveyProgress />, title: "Progress & Coverage Survey", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/reports/survey-indicators", element: <ReportSurveyIndicators />, title: "Capaian Indikator Survey", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/reports/phs-kabupaten", element: <ReportPHSKabupaten />, title: "Rekap PHBS Kabupaten", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/reports/iks-wilayah", element: <ReportIKS />, title: "Laporan PHS Wilayah", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/settings/periods", element: <SystemSettings />, title: "Periode & Target Tahunan", allowedRoles: ['admin', 'dinkes', 'puskesmas'] })}
        {RoleRoute({ path: "/admin/settings/rbac", element: <MasterRoleMenu />, title: "Manajemen Role & Menu", allowedRoles: ['admin'] })}
        {RoleRoute({ path: "/admin/settings/audit", element: <AuditLogs />, title: "Audit Trail", allowedRoles: ['admin'] })}

        <Route path="/dashboard" element={<LegacyRedirect />} />
        <Route path="/survey/new" element={<Navigate to="/kader/surveys/new" replace />} />
        <Route path="/surveyor/draft" element={<Navigate to="/kader/surveys/drafts" replace />} />
        <Route path="/surveyor/history" element={<Navigate to="/kader/surveys/history" replace />} />
        <Route path="/surveyor/intervensi/jadwal" element={<Navigate to="/kader/interventions/schedule" replace />} />
        <Route path="/surveyor/intervensi/log" element={<Navigate to="/kader/interventions/log" replace />} />
        <Route path="/surveyor/wilayah-binaan" element={<Navigate to="/kader/profile/wilayah" replace />} />
        <Route path="/surveyor/profil" element={<Navigate to="/kader/profile/account" replace />} />
        <Route path="/reports" element={<RoleBasedReportsRedirect />} />

        {/* Root Route: Landing Page (halaman awal sebelum login) */}
        <Route path="/" element={
          <LandingPage
            isAuthenticated={authState.authenticated}
            roleHomePath={getRoleHomePath(getUserRole())}
          />
        } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  )
}

