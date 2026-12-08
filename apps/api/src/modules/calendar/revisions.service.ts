import { estimateTopic, type RetentionEstimate } from '../analytics/retention-estimate.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { Note } from '../../models/Note.js'
import { PracticeSession } from '../../models/PracticeSession.js'
import { Subject } from '../../models/Subject.js'
import { schedulingContext, subjectRetention } from '../analytics/frequency.service.js'
import { deadlineInterval, type RevisionDeadline } from '../analytics/revision-policy.js'
import { addDays, calendarDay, dayDate } from '../../shared/utils/calendar-day.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { toPublicNoteId } from '../../shared/utils/note-id.js'
import type { RevisionsQuery } from './calendar.schemas.js'

export interface RevisionOccurrence {
  id: string
  noteId: string
  title: string
  subject: string
  date: string
  state: 'scheduled' | 'tentative' | 'overdue' | 'completed'
  initialAssessment: boolean
  retentionEstimate?: RetentionEstimate
  retentionScore: number | null
  explanation: string
  sourceSessionId?: string
  deadline?: string
  canPractice: boolean
}

export function forecastDates(next: string, interval: number, today: string, horizon: string, deadlines: RevisionDeadline[]): string[] {
  if (next < today) return []
  const dates: string[] = []
  let cursor = next
  while (cursor < horizon) {
    cursor = addDays(cursor, deadlineInterval(interval, cursor, deadlines))
    if (cursor <= horizon) dates.push(cursor)
  }
  return dates
}

export function compareRevisionUrgency(a: RevisionOccurrence, b: RevisionOccurrence): number {
  return Number(b.state === 'overdue') - Number(a.state === 'overdue')
    || a.date.localeCompare(b.date)
    || (a.retentionScore ?? 101) - (b.retentionScore ?? 101)
    || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999')
    || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
}

export async function listRevisions(publicUserId: string, query: RevisionsQuery, now = new Date()) {
  const userId = fromPublicUserId(publicUserId)
  const [notes, context, registered] = await Promise.all([Note.find({ userId }), schedulingContext(userId.toString()), Subject.find({ userId })])
  const today = calendarDay(now, context.timeZone)
  const forecastThrough = addDays(today, 30)
  const from = query.from ?? today
  const to = query.to ?? addDays(from, 30)
  if (from > to || dayDate(to).getTime() - dayDate(from).getTime() > 366 * 86400000) throw new ApiError(400, 'INVALID_DATE_RANGE', 'Date range must be ordered and at most 366 days.')
  const inRange = (day: string) => day >= from && day <= to
  const events: RevisionOccurrence[] = []
  const backlog: RevisionOccurrence[] = []
  const subjects = new Set([...registered.map(s => s.name), ...notes.map(n => n.subject)])
  const subjectScores = Object.fromEntries([...subjects].map(s => [s, subjectRetention(notes.filter(n => n.subject === s))]))
  for (const note of notes) {
    if (query.subject && note.subject !== query.subject || !note.nextReviewDate) continue
    const date = note.nextReviewDate.toISOString().slice(0, 10)
    const initialAssessment = note.practiceCount === 0
    const deadlines = context.deadlines.filter(d => (!d.subject || d.subject === note.subject) && d.date >= today)
    const deadline = deadlines.map(d => d.date).sort()[0]
    const interval = Math.max(1, note.interval)
    const event: RevisionOccurrence = {
      id: `${note.id}:scheduled`, noteId: toPublicNoteId(note._id), title: note.title, subject: note.subject,
      date, state: date < today ? 'overdue' : 'scheduled', initialAssessment,
      retentionEstimate: estimateTopic(note, now),
      retentionScore: initialAssessment ? null : note.retentionHealth,
      explanation: initialAssessment ? 'Complete an initial quiz to calculate your retention and revision spacing.'
        : `Last test score: ${note.retentionHealth}%. Subject test average: ${subjectScores[note.subject]}%. Current gap: ${interval} day${interval === 1 ? '' : 's'}.${deadline ? ` Upcoming deadline: ${deadline}.` : ''}`,
      sourceSessionId: note.lastCompletedSessionId ?? undefined, deadline, canPractice: true,
    }
    if (event.state === 'overdue') backlog.push(event)
    if (inRange(date)) events.push(event)
    if (!initialAssessment && note.interval > 0) {
      for (const future of forecastDates(date, interval, today, forecastThrough, deadlines)) {
        if (inRange(future)) events.push({ ...event, id: `${note.id}:tentative:${future}`, date: future, state: 'tentative', canPractice: false,
          explanation: 'Estimated date assuming you complete each preceding revision at your current spacing. Your next quiz may change this forecast.' })
      }
    }
  }
  // Widen the timestamp window, then filter by the student's calendar day (including DST).
  const sessions = await PracticeSession.find({ userId, active: false, completedAt: { $gte: dayDate(addDays(from, -2)), $lt: dayDate(addDays(to, 2)) } })
  const byId = new Map(notes.map(n => [n.id, n]))
  for (const session of sessions) {
    const date = calendarDay(session.completedAt!, context.timeZone)
    if (!inRange(date)) continue
    const note = byId.get(session.noteId.toString())
    const summary = session.completionSummary
    const subject = summary?.subject ?? note?.subject ?? 'Deleted subject'
    subjects.add(subject)
    if (query.subject && subject !== query.subject) continue
    const answers = Object.values(session.responses ?? {}) as Array<{ correctness: number; clarity: number; completeness: number }>
    const score = summary?.retentionScore ?? (answers.length ? Math.round(answers.reduce((sum, a) => sum + a.correctness * .5 + a.clarity * .3 + a.completeness * .2, 0) / answers.length) : null)
    events.push({ id: `${session.id}:completed`, noteId: toPublicNoteId(session.noteId), title: summary?.title ?? note?.title ?? 'Deleted topic', subject, date, state: 'completed', initialAssessment: false,
      retentionScore: score, sourceSessionId: session.id, canPractice: false, explanation: score == null ? 'Completed quiz.' : `Completed quiz. Measured retention: ${score}%.` })
  }
  return { today, timeZone: context.timeZone, from, to, forecastThrough, subjects: [...subjects].sort(), subjectScores, events: events.sort(compareRevisionUrgency), backlog: backlog.sort(compareRevisionUrgency) }
}
