import { ArrowLeft, BookOpen } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { KnowledgeGraphPanel } from '../components/dashboard/KnowledgeGraphPanel'
import { useAuth } from '../context/AuthContext'

export function KnowledgeGraphPage() {
  const { isAuthenticated, user, logout } = useAuth()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="theme-page min-h-screen text-[#f5efe8]">
      <header className="border-b border-white/10 bg-[#151719]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/student" className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e8c89b]/10 text-[#e8c89b]">
              <BookOpen className="h-4 w-4" />
            </span>
            MemoRoute
          </Link>
          <nav className="flex items-center gap-3 sm:gap-5" aria-label="Student navigation">
            <Link to="/student" className="hidden text-sm text-white/65 transition hover:text-white sm:block">Home</Link>
            <Link to="/revisions" className="hidden text-sm text-white/65 transition hover:text-white sm:block">Revisions</Link>
            <Link to="/subjects" className="text-xs text-white/65 transition hover:text-white sm:text-sm">Subjects</Link>
            <Link to="/resources" className="hidden text-sm text-white/65 transition hover:text-white md:block">Resources</Link>
            <Link to="/graph" className="text-xs font-medium text-[#e8c89b] sm:text-sm">Graph</Link>
            <span className="hidden text-sm text-white/45 md:block">{user?.name}</span>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:bg-white/5 hover:text-white"
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link to="/student" className="mb-5 inline-flex items-center gap-2 text-xs font-medium text-white/50 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>
        <div className="mb-4">
          <p className="text-xs font-semibold text-[#e8c89b]">Personalized retention</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Knowledge &amp; Retention Graph
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">
            Track how your recalled concepts, note retention scores, and related topics evolve after each text or voice session.
          </p>
        </div>

        <KnowledgeGraphPanel />
      </main>
    </div>
  )
}
