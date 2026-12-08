import { retentionLabel, topicRetention } from '../lib/retention'
import { useRetentionRefresh } from '../lib/use-retention-refresh'
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { StudentNavigation } from '../components/StudentNavigation'
import { AddSubjectButton } from '../components/AddSubjectButton'
import { RetentionChart } from '../components/dashboard/RetentionChart'
import { fetchRetentionHistory, type RetentionHistory } from '../lib/api/analytics.api'
import { fetchSubjects, fetchSubjectTopics, type SubjectSummary } from '../lib/api/subjects.api'
import type { NoteItem } from '../context/NotesContext'
const delta = (value: number | null) => value === null ? 'Not enough history' : `${value > 0 ? '+' : ''}${value} percentage points`
export function Analytics() {
  const { isAuthenticated, isLoading } = useAuth()
  const [range, setRange] = useState('30')
  const [subject, setSubject] = useState('')
  const selectionKey = `${range}/${subject}`
  const [response, setResponse] = useState<{ key: string; history: RetentionHistory } | null>(null)
  const data = response?.key === selectionKey ? response.history : null
  const counts = subject ? data?.subjects.find(s => s.name === subject) : data?.current
  const [subjects, setSubjects] = useState<SubjectSummary[]>([])
  const [topics, setTopics] = useState<NoteItem[]>([])
  const [error, setError] = useState('')
  const refreshTick = useRetentionRefresh()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false
    setError('')
    Promise.all([fetchRetentionHistory(range, subject), fetchSubjects(), subject ? fetchSubjectTopics(subject) : Promise.resolve([])]).then(([history, all, details]) => {
      if (!cancelled) { setResponse({ key: `${range}/${subject}`, history }); setSubjects(all); setTopics(details) }
    }).catch(() => { if (!cancelled) setError('Could not load analytics. Please retry.') })
    return () => { cancelled = true }
  }, [isAuthenticated, range, subject, retry, refreshTick])
  if (isLoading) return <p>Loading account…</p>
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <div className="theme-page min-h-screen text-white"><StudentNavigation /><main className="mx-auto max-w-6xl px-4 py-9 sm:px-6">
    <h1 className="text-3xl font-semibold">Retention analytics</h1><p className="mt-2 text-sm text-white/60">Estimated retention between tests, alongside your recorded results. Dates are shown in UTC.</p>
    <div className="my-5 flex flex-wrap items-center gap-4"><label className="text-sm">Period <select value={range} onChange={e => setRange(e.target.value)} className="ml-2 rounded-lg bg-[#242627] p-2">{['7','30','90','all'].map(v => <option key={v} value={v}>{v === 'all' ? 'All time' : `${v} days`}</option>)}</select></label><label className="text-sm">View <select value={subject} onChange={e => setSubject(e.target.value)} className="ml-2 rounded-lg bg-[#242627] p-2"><option value="">All subjects</option>{subjects.map(s => <option key={s.name}>{s.name}</option>)}</select></label><AddSubjectButton /></div>
    {error ? <p role="alert" className="text-rose-300">{error} <button className="underline" onClick={() => setRetry(v => v+1)}>Retry</button></p> : !data ? <p>Loading retention history…</p> : <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[[subject ? `${subject} estimated retention` : 'Estimated retention', retentionLabel(data.retentionEstimate ? data.retentionEstimate.score : data.current.overall)], ['Tested topics', `${counts?.rated ?? 0} / ${counts?.total ?? 0}`], ['Completed tests (all subjects)', String(data.completedTests)], [subject ? `${subject} change` : 'Overall change', delta(data.estimatedChange !== undefined ? data.estimatedChange : data.change)]].map(([label,value]) => <section key={label} className="rounded-xl border border-white/10 bg-white/[0.03] p-5"><h2 className="text-sm text-white/60">{label}</h2><p className="mt-3 text-xl font-semibold">{value}</p></section>)}</div>
      <section className="my-6 rounded-xl border border-white/10 bg-white/[0.03] p-5"><h2 className="text-xl font-semibold">{subject || 'Overall'} retention over time</h2><RetentionChart key={`${range}-${subject}`} data={data} /><p className="mt-4 text-xs text-white/60">The curve estimates forgetting between completed tests. Test markers show updates; earlier recorded history remains in the data table. Estimates do not change your review dates.</p></section>
      <h2 className="text-xl font-semibold">All subjects</h2>
      {!data.subjects.length && <p className="mt-3 text-white/60">Add your first subject to begin tracking progress.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.subjects.map(s => <button key={s.name} onClick={() => setSubject(s.name)} className="rounded-xl border border-white/10 p-4 text-left hover:bg-white/5"><h3 className="font-semibold text-[#e8c89b]">{s.name}</h3><p className="mt-2 text-2xl">{retentionLabel(s.retentionEstimate ? s.retentionEstimate.score : s.score)}</p><p className="mt-2 text-xs text-white/60">{s.rated}/{s.total} topics tested · {subjects.find(v => v.name === s.name)?.dueTodayCount ?? 0} due</p><p className="mt-2 text-xs text-white/60">{delta(s.estimatedChange !== undefined ? s.estimatedChange : s.change)}</p></button>)}</div>
      {subject && <section className="mt-7"><h2 className="text-xl font-semibold">{subject} topics</h2>{!topics.length && <p className="mt-3 text-white/60">No topics yet. <Link to={`/topics/new?subject=${encodeURIComponent(subject)}`} className="text-[#e8c89b]">Add a topic</Link></p>}<ul className="mt-3 divide-y divide-white/10">{topics.map(t => <li key={t.id} className="flex flex-wrap justify-between gap-3 py-4"><div><h3>{t.title}</h3><p className="mt-1 text-sm text-white/60">{retentionLabel(topicRetention(t))} estimated retention · Next review: {t.nextReviewDate ?? 'Not scheduled'} · Interval: {t.interval || 1} days</p></div><Link to={`/practice/${t.id}`} className="text-[#e8c89b]">Practice →</Link></li>)}</ul></section>}
    </>}
  </main></div>
}
