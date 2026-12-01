import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { StudentNavigation } from '../components/StudentNavigation'
import { StudentCalendar } from '../components/dashboard/StudentCalendar'
import { useAuth } from '../context/AuthContext'
import { useNotes, type StudyModeType } from '../context/NotesContext'
import { updateCalendarSettings } from '../lib/api/calendar.api'
import { browserTimeZone } from '../lib/calendar-day'

function CalendarPreferences() {
  const { studyMode, examTargetDate, examTitle, timeZone, today, refreshFromApi } = useNotes()
  const [mode, setMode] = useState<StudyModeType>(studyMode)
  const [date, setDate] = useState(examTargetDate)
  const [title, setTitle] = useState(examTitle)
  const [zone, setZone] = useState(timeZone)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const inputClass = 'mt-1 block w-full rounded-md border border-white/15 bg-[#151719] px-3 py-2 text-sm text-white'
  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await updateCalendarSettings({ studyMode: mode, examTargetDate: mode === 'exam' ? date : '', examTitle: title, timeZone: zone })
      await refreshFromApi()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save calendar preferences.') }
    finally { setSaving(false) }
  }
  return <details className="mt-5 rounded-xl border border-white/10 p-4">
    <summary className="cursor-pointer text-sm font-medium text-white/80">Calendar preferences</summary>
    <form onSubmit={event => void save(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-xs text-white/65">Study mode<select className={inputClass} value={mode} onChange={e => setMode(e.target.value as StudyModeType)}><option value="skill">Ongoing learning</option><option value="exam">Prepare for an exam</option></select></label>
      <label className="text-xs text-white/65">Time zone<input required list="calendar-timezones" className={inputClass} value={zone} onChange={e => setZone(e.target.value)} /><datalist id="calendar-timezones">{[...new Set([timeZone, browserTimeZone(), 'UTC', 'Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Singapore', 'Australia/Sydney'])].map(z => <option key={z} value={z} />)}</datalist></label>
      {mode === 'exam' && <><label className="text-xs text-white/65">Exam name<input required maxLength={200} className={inputClass} value={title} onChange={e => setTitle(e.target.value)} /></label><label className="text-xs text-white/65">Exam date<input required type="date" min={today} className={inputClass} value={date} onChange={e => setDate(e.target.value)} /></label><p className="text-xs text-white/50 sm:col-span-2">This exam adjusts all subjects. For a subject-specific test, use “Add a date” in the calendar.</p></>}
      {error && <p role="alert" className="text-sm text-rose-300 sm:col-span-2">{error}</p>}
      <button disabled={saving} className="w-fit rounded-lg bg-[#e8c89b] px-4 py-2 text-sm font-semibold text-[#211b18] disabled:opacity-50">{saving ? 'Saving…' : 'Save preferences'}</button>
    </form>
  </details>
}

export function RevisionCalendarPage() {
  const { isAuthenticated } = useAuth()
  const { notes, importantDates, studyMode, examTargetDate, examTitle, timeZone, isLoading, refreshError, refreshFromApi, addImportantDate } = useNotes()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <div className="theme-page min-h-screen text-white">
    <StudentNavigation />
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link to="/student" className="text-sm text-white/55">← Back to home</Link>
      <h1 className="mt-5 text-3xl font-semibold">Your revision plan</h1>
      <p className="mt-2 text-sm text-white/60">All your subjects, scheduled around your latest quiz results. Lower retention brings revisions closer together.</p>
      {!isLoading && <CalendarPreferences key={`${studyMode}:${examTargetDate}:${examTitle}:${timeZone}`} />}
      <StudentCalendar notes={notes} importantDates={importantDates} studyMode={studyMode} examTargetDate={examTargetDate} examTitle={examTitle} isLoading={isLoading} refreshError={refreshError} onRetry={refreshFromApi} addImportantDate={addImportantDate} />
    </main>
  </div>
}
