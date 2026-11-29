import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, ExternalLink, FileText, FolderOpen, Trash2, Upload } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { NoteItem } from '../context/NotesContext'
import type { StudyMaterial } from '../lib/api/notes.api'
import {
  deleteSubjectResource,
  fetchSubjectResourceFile,
  fetchSubjectResources,
  fetchSubjectTopics,
  fetchSubjects,
  uploadSubjectResource,
  type SubjectSummary,
} from '../lib/api/subjects.api'

function StudentHeader() {
  const { user, logout } = useAuth()
  return (
    <header className="border-b border-white/10 bg-[#151719]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/student" className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e8c89b]/10 text-[#e8c89b]"><BookOpen className="h-4 w-4" /></span>
          MemoRoute
        </Link>
        <nav className="flex items-center gap-3 sm:gap-5" aria-label="Student navigation">
          <Link to="/student" className="hidden text-sm text-white/65 transition hover:text-white sm:block">Home</Link>
          <Link to="/revisions" className="hidden text-sm text-white/65 transition hover:text-white sm:block">Revisions</Link>
          <Link to="/subjects" className="text-xs text-white/75 transition hover:text-white sm:text-sm">Subjects</Link>
          <Link to="/resources" className="text-xs text-white/75 transition hover:text-white sm:text-sm">Resources</Link>
          <Link to="/graph" className="hidden text-sm text-white/65 transition hover:text-white sm:block">Graph</Link>
          <span className="hidden text-sm text-white/45 md:block">{user?.name}</span>
          <button type="button" onClick={() => void logout()} className="rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:bg-white/5 hover:text-white">Sign out</button>
        </nav>
      </div>
    </header>
  )
}

function SubjectPageFrame({ eyebrow, title, description, children }: {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="theme-page min-h-screen text-[#f5efe8]">
      <StudentHeader />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link to="/student" className="mb-5 inline-flex items-center gap-2 text-xs font-medium text-white/50 transition hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to home</Link>
        <div className="mb-7">
          <p className="text-xs font-semibold text-[#e8c89b]">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">{description}</p>
        </div>
        {children}
      </main>
    </div>
  )
}

function PageMessage({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-white/10 bg-white/[0.035] p-6 text-sm text-white/60">{children}</div>
}

export function SubjectsPage() {
  const { isAuthenticated } = useAuth()
  const [subjects, setSubjects] = useState<SubjectSummary[]>([])
  const [selected, setSelected] = useState('')
  const [topics, setTopics] = useState<NoteItem[]>([])
  const [loading, setLoading] = useState(true)
  const [topicsLoading, setTopicsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchSubjects()
      .then((result) => {
        setSubjects(result)
        setSelected((current) => current || result[0]?.name || '')
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load subjects.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!selected) {
      setTopics([])
      return
    }
    setTopicsLoading(true)
    fetchSubjectTopics(selected)
      .then(setTopics)
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load topics.'))
      .finally(() => setTopicsLoading(false))
  }, [selected])

  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <SubjectPageFrame eyebrow="Your study space" title="View Subjects" description="Browse subjects from your saved study topics, then open any topic to continue practicing.">
      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-sm text-rose-200">{error}</p>}
      {loading ? <PageMessage>Loading your subjects…</PageMessage> : subjects.length === 0 ? (
        <PageMessage><p>You don’t have any subjects yet.</p><Link to="/topics/new" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#e8c89b] px-4 py-2.5 text-xs font-semibold text-[#211b18]">Add your first topic <ArrowRight className="h-4 w-4" /></Link></PageMessage>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <section className="rounded-xl border border-white/10 bg-white/[0.025] p-3" aria-label="Subjects">
            <h2 className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Subjects · {subjects.length}</h2>
            <div className="space-y-1">
              {subjects.map((subject) => (
                <button key={subject.name} type="button" onClick={() => { setSelected(subject.name); setError('') }} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left transition ${selected === subject.name ? 'bg-[#e8c89b]/10 text-white' : 'text-white/65 hover:bg-white/[0.04] hover:text-white'}`}>
                  <span className="truncate text-sm font-medium">{subject.name}</span>
                  <span className="shrink-0 text-xs text-white/40">{subject.topicCount}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="rounded-xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-white/8 pb-4">
              <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c89b]">Selected subject</p><h2 className="mt-1 text-xl font-semibold text-white">{selected}</h2></div>
              <span className="text-xs text-white/40">{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</span>
            </div>
            {topicsLoading ? <PageMessage>Loading topics…</PageMessage> : topics.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/10 p-5 text-sm text-white/50">No topics are saved in this subject yet. Your subject resources are still available in <Link to="/resources" className="text-[#e8c89b] hover:text-white">View Resources</Link>.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {topics.map((topic) => (
                  <li key={topic.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
                    <div className="min-w-0"><h3 className="truncate text-sm font-semibold text-white">{topic.title}</h3><p className="mt-1 line-clamp-2 text-xs leading-5 text-white/45">{topic.content.slice(0, 180)}</p></div>
                    <Link to={`/practice/${topic.id}`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#e8c89b]/25 px-3 py-2 text-xs font-semibold text-[#e8c89b] transition hover:bg-[#e8c89b]/10">Open topic <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </SubjectPageFrame>
  )
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function ResourcesPage() {
  const { isAuthenticated } = useAuth()
  const [subjects, setSubjects] = useState<SubjectSummary[]>([])
  const [selected, setSelected] = useState('')
  const [resources, setResources] = useState<StudyMaterial[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    fetchSubjects()
      .then((result) => {
        setSubjects(result)
        setSelected((current) => current || result[0]?.name || '')
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load subjects.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!selected) {
      setResources([])
      return
    }
    setLoading(true)
    fetchSubjectResources(selected)
      .then(setResources)
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load resources.'))
      .finally(() => setLoading(false))
  }, [selected])

  if (!isAuthenticated) return <Navigate to="/login" replace />

  const refreshResources = async (subject = selected) => {
    if (!subject) return
    const result = await fetchSubjectResources(subject)
    setResources(result)
    const updatedSubjects = await fetchSubjects()
    setSubjects(updatedSubjects)
  }

  const submitUpload = async () => {
    if (!file || !selected) return
    setError('')
    setNotice('')
    setUploading(true)
    try {
      await uploadSubjectResource(selected, file)
      await refreshResources()
      setFile(null)
      setNotice(`${file.name} was added to ${selected}.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not upload this resource.')
    } finally {
      setUploading(false)
    }
  }

  const openResource = async (resource: StudyMaterial, disposition: 'inline' | 'attachment') => {
    setError('')
    const previewWindow = disposition === 'inline' ? window.open('', '_blank') : null
    if (previewWindow) previewWindow.opener = null
    try {
      const file = await fetchSubjectResourceFile(selected, resource.id, disposition)
      const objectUrl = URL.createObjectURL(file.blob)
      if (previewWindow) {
        previewWindow.location.href = objectUrl
      } else {
        const anchor = document.createElement('a')
        anchor.href = objectUrl
        anchor.download = file.fileName
        document.body.append(anchor)
        anchor.click()
        anchor.remove()
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      previewWindow?.close()
      setError(caught instanceof Error ? caught.message : 'Could not open this resource.')
    }
  }

  const removeResource = async (resource: StudyMaterial) => {
    if (!selected) return
    setError('')
    try {
      await deleteSubjectResource(selected, resource.id)
      setResources((current) => current.filter((item) => item.id !== resource.id))
      const updatedSubjects = await fetchSubjects()
      setSubjects(updatedSubjects)
      setNotice(`${resource.originalName} was deleted.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this resource.')
    }
  }

  return (
    <SubjectPageFrame eyebrow="Your study library" title="View Resources" description="Keep PDFs, Word documents, images, and text files with the subject you’re studying. These resources remain available across sessions and can ground topic evaluations.">
      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm text-emerald-200">{notice}</p>}
      {subjects.length === 0 && !loading ? (
        <PageMessage><p>Add a topic first so you have a subject for its resources.</p><Link to="/topics/new" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#e8c89b] px-4 py-2.5 text-xs font-semibold text-[#211b18]">Add a topic <ArrowRight className="h-4 w-4" /></Link></PageMessage>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <section className="space-y-4 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <label className="block"><span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Subject</span><select value={selected} onChange={(event) => { setSelected(event.target.value); setFile(null); setError(''); setNotice('') }} className="w-full rounded-lg border border-white/10 bg-[#191b1c] px-3 py-3 text-sm text-white outline-none focus:border-[#e8c89b]/50">{subjects.map((subject) => <option key={subject.name} value={subject.name}>{subject.name}</option>)}</select></label>
            <div className="rounded-lg border border-dashed border-white/15 p-4">
              <p className="text-sm font-semibold text-white">Add a resource</p>
              <p className="mt-1 text-xs leading-5 text-white/45">PDF, DOCX, TXT, Markdown, PNG, JPEG, or WebP · up to 10 MB</p>
              <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/75 transition hover:bg-white/5"><Upload className="h-4 w-4 text-[#e8c89b]" /> Choose file<input type="file" accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="sr-only" /></label>
              {file && <p className="mt-3 truncate text-xs text-white/60" title={file.name}>{file.name} · {formatBytes(file.size)}</p>}
              <button type="button" onClick={() => void submitUpload()} disabled={!file || !selected || uploading} className="mt-3 w-full rounded-lg bg-[#e8c89b] px-4 py-3 text-xs font-bold text-[#211b18] transition hover:bg-[#f0d8b6] disabled:cursor-not-allowed disabled:opacity-45">{uploading ? 'Uploading and extracting…' : 'Upload to subject'}</button>
            </div>
          </section>
          <section className="min-w-0 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:p-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-white/8 pb-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c89b]">Subject library</p><h2 className="mt-1 text-xl font-semibold text-white">{selected || 'Resources'}</h2></div><span className="text-xs text-white/40">{resources.length} {resources.length === 1 ? 'resource' : 'resources'}</span></div>
            {loading ? <PageMessage>Loading resources…</PageMessage> : resources.length === 0 ? <PageMessage>No resources are saved under this subject yet.</PageMessage> : (
              <ul className="space-y-3">
                {resources.map((resource) => (
                  <li key={resource.id} className="rounded-lg border border-white/8 bg-black/10 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8c89b]/10 text-[#e8c89b]"><FileText className="h-4 w-4" /></span><div className="min-w-0"><h3 className="break-words text-sm font-semibold text-white">{resource.title}</h3><p className="mt-1 break-all text-xs text-white/45">{resource.originalName} · {formatBytes(resource.fileSizeBytes)} · {new Date(resource.createdAt).toLocaleDateString()}</p></div></div>
                      <button type="button" onClick={() => void removeResource(resource)} aria-label={`Delete ${resource.originalName}`} title="Delete resource" className="rounded-md p-2 text-white/40 transition hover:bg-rose-300/10 hover:text-rose-200"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    {!resource.hasOriginalFile && <p className="mt-3 text-xs text-amber-200/70">The original upload predates file storage. You can still view or download its extracted text.</p>}
                    {resource.preview && <details className="mt-3 rounded-md border border-white/8 px-3 py-2"><summary className="cursor-pointer text-xs font-medium text-white/55">Extracted text preview</summary><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-white/45">{resource.preview}{resource.isTruncated ? '…' : ''}</p></details>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => void openResource(resource, 'inline')} className="inline-flex items-center gap-1.5 rounded-md border border-white/12 px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/5 hover:text-white"><ExternalLink className="h-3.5 w-3.5" /> View</button>
                      <button type="button" onClick={() => void openResource(resource, 'attachment')} className="inline-flex items-center gap-1.5 rounded-md border border-white/12 px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/5 hover:text-white"><ArrowDownToLine className="h-3.5 w-3.5" /> Download</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      <div className="mt-5 flex items-center gap-2 text-xs text-white/40"><FolderOpen className="h-4 w-4" /> Subject resources are stored with your account and included when evaluating topics in this subject.</div>
    </SubjectPageFrame>
  )
}
