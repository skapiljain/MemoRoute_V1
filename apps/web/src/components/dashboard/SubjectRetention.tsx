import { retentionLabel } from '../../lib/retention'
import { AddSubjectButton } from '../AddSubjectButton'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSubjects, type SubjectSummary } from '../../lib/api/subjects.api'
import { useNotes } from '../../context/NotesContext'

export function SubjectRetention() {
  const { notes } = useNotes()
  const [subjects, setSubjects] = useState<SubjectSummary[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchSubjects().then(data => { if (!cancelled) { setSubjects(data); setError('') } })
      .catch(() => { if (!cancelled) setError('Could not load subject retention.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [notes, retry])
  return <section className="my-6 rounded-xl border border-white/10 bg-white/[0.03] p-5" aria-label="Subject retention">
    <h2 className="text-xl font-semibold text-white">Subject retention</h2>
    <AddSubjectButton /> <Link to="/analytics" className="ml-4 text-sm text-[#e8c89b]">View analytics →</Link>
    <p className="mt-2 text-sm text-white/55">Estimated retention fades between tests. Recorded scores still determine review dates.</p>
    {loading ? <p className="mt-4 text-white/60">Loading subject scores…</p> : error ? <p role="alert" className="mt-4 text-rose-300">{error} <button onClick={() => setRetry(v => v + 1)} className="underline">Retry</button></p> : subjects.length === 0 ? <p className="mt-4 text-white/60">Add a topic to start tracking retention.</p> :
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">{subjects.map(subject => <li key={subject.name} className="rounded-lg border border-white/10 p-4">
        <Link to={`/subjects?subject=${encodeURIComponent(subject.name)}`} className="font-semibold text-[#e8c89b]">{subject.name}</Link>
        <p className="mt-2 text-2xl text-white">{retentionLabel(subject.retentionEstimate ? subject.retentionEstimate.score : subject.retentionScore)}</p>
        <p className="mt-2 text-xs text-white/60">{subject.ratedTopicCount} of {subject.topicCount} topics tested · {subject.dueTodayCount} due</p>
      </li>)}</ul>}
  </section>
}
