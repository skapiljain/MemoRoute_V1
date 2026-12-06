import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { AuthProvider } from './context/AuthContext'
import { NotesProvider } from './context/NotesContext'
import { SubscriptionProvider } from './context/SubscriptionContext'
import { PageLoader } from './components/ui/page-loader'
import { Home } from './pages/Home'
import { Login } from './pages/Login'

const RevisionCalendarPage = lazy(() => import('./pages/RevisionCalendarPage').then(m => ({ default: m.RevisionCalendarPage })))

const Analytics = lazy(() => import('./pages/Analytics').then(m => ({ default: m.Analytics })))
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })))

const StudentDashboard = lazy(() =>
  import('./pages/StudentFlow').then((m) => ({ default: m.StudentDashboard })),
)
const RevisionSubjectsPage = lazy(() =>
  import('./pages/StudentFlow').then((m) => ({ default: m.RevisionSubjectsPage })),
)
const NewTopicPage = lazy(() =>
  import('./pages/StudentFlow').then((m) => ({ default: m.NewTopicPage })),
)
const PracticeQuestionPage = lazy(() =>
  import('./pages/StudentFlow').then((m) => ({ default: m.PracticeQuestionPage })),
)
const SubjectsPage = lazy(() =>
  import('./pages/SubjectResources').then((m) => ({ default: m.SubjectsPage })),
)
const ResourcesPage = lazy(() =>
  import('./pages/SubjectResources').then((m) => ({ default: m.ResourcesPage })),
)

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="theme-page min-h-screen">
          <PageLoader />
        </div>
      }
    >
      <div className="page-enter">{children}</div>
    </Suspense>
  )
}

function HomeRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  if (isLoading) {
    return <div className="theme-page min-h-screen"><PageLoader /></div>
  }
  return isAuthenticated ? <Navigate to="/student" replace /> : <Home />
}

function AppRoutes() {
  const { isLoading } = useAuth()
  if (isLoading) return <div className="theme-page min-h-screen"><PageLoader /></div>
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/login" element={<Login />} />
      <Route path="/student" element={<LazyPage><StudentDashboard /></LazyPage>} />
      <Route path="/calendar" element={<LazyPage><RevisionCalendarPage /></LazyPage>} />
      <Route path="/revisions" element={<LazyPage><RevisionSubjectsPage /></LazyPage>} />
      <Route path="/topics/new" element={<LazyPage><NewTopicPage /></LazyPage>} />
      <Route path="/practice/:noteId" element={<LazyPage><PracticeQuestionPage /></LazyPage>} />
      <Route path="/subjects" element={<LazyPage><SubjectsPage /></LazyPage>} />
      <Route path="/resources" element={<LazyPage><ResourcesPage /></LazyPage>} />
      <Route path="/analytics" element={<LazyPage><Analytics /></LazyPage>} />
      <Route path="/dashboard" element={<LazyPage><Dashboard /></LazyPage>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <SubscriptionProvider>
        <NotesProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </NotesProvider>
      </SubscriptionProvider>
    </AuthProvider>
  )
}
