import { recordMemoryReview } from './retention-memory.service.js'
import { Types } from 'mongoose'
import { Note } from '../../models/Note.js'
import { User } from '../../models/User.js'
import { ImportantDate } from '../../models/ImportantDate.js'
import { PracticeSession } from '../../models/PracticeSession.js'
import { applyReviewAfterEvaluation } from './spaced-repetition.service.js'
import { frequencyInterval, scoreInterval, deadlineInterval, SCHEDULING_POLICY_VERSION, type RevisionDeadline } from './revision-policy.js'
import { addDays, calendarDay, dayDate } from '../../shared/utils/calendar-day.js'
import { ApiError } from '../../shared/utils/api-error.js'
import type { FeynmanEvaluationResponse } from '../evaluations/evaluations.schemas.js'

export { frequencyInterval } from './revision-policy.js'

export function subjectRetention(notes: Array<{ practiceCount: number; retentionHealth: number }>): number | null {
  const rated = notes.filter(n => n.practiceCount > 0)
  return rated.length ? Math.round(rated.reduce((sum, n) => sum + n.retentionHealth, 0) / rated.length) : null
}

export async function schedulingContext(userId: string) {
  const [user, dates] = await Promise.all([User.findById(userId), ImportantDate.find({ userId, priority: { $in: ['high', 'medium'] } }).sort({ date: 1, _id: 1 })])
  const deadlines: RevisionDeadline[] = dates.map(d => ({ date: d.date.toISOString().slice(0, 10), subject: d.subject, kind: 'important' }))
  if (user?.calendarSettings?.studyMode === 'exam' && user.calendarSettings.examTargetDate) {
    deadlines.push({ date: user.calendarSettings.examTargetDate.toISOString().slice(0, 10), kind: 'exam' })
  }
  return { timeZone: user?.calendarSettings?.timeZone ?? 'UTC', deadlines }
}

export async function completeRevision(userId: string, noteId: string, sessionId: string, answers: FeynmanEvaluationResponse[], now = new Date()) {
  const note = await Note.findOne({ _id: noteId, userId })
  if (!note) throw new Error('Topic no longer exists')
  if (!answers.length) throw new Error('A completed quiz needs answers')
  if (note.lastCompletedSessionId !== sessionId) {
    // A completed older session must never overwrite a newer review.
    if (Types.ObjectId.isValid(sessionId) && await PracticeSession.exists({ _id: sessionId, userId, active: false })) return note
    const mean = (key: 'lectorScore' | 'correctness' | 'clarity' | 'completeness') => answers.reduce((sum, a) => sum + a[key], 0) / answers.length
    const scores = { lectorScore: mean('lectorScore'), correctness: mean('correctness'), clarity: mean('clarity'), completeness: mean('completeness') }
    const review = applyReviewAfterEvaluation({ easinessFactor: note.easinessFactor, interval: note.baseIntervalDays ?? note.interval, repetition: note.repetition }, scores, { studyMode: 'skill' }, now)
    const baseIntervalDays = scoreInterval(review.retentionHealth, note.schedulingPolicyVersion === SCHEDULING_POLICY_VERSION ? (note.baseIntervalDays ?? undefined) : undefined)
    await Note.updateOne({ _id: note._id, lastCompletedSessionId: note.lastCompletedSessionId ?? null }, {
      $set: { retentionHealth: review.retentionHealth, lectorScore: scores.lectorScore, easinessFactor: review.easinessFactor, repetition: review.repetition, baseIntervalDays, schedulingPolicyVersion: SCHEDULING_POLICY_VERSION, reviewCompletedAt: now, lastPracticed: now, lastCompletedSessionId: sessionId },
      $inc: { practiceCount: 1 },
    })
  }
  const completed = await rescheduleSubject(userId, noteId, now, true)
  if (completed.lastCompletedSessionId === sessionId) await recordMemoryReview(completed, sessionId, completed.reviewCompletedAt!, { sessionId })
  return Note.findById(completed._id).orFail()
}

/** Re-read inputs after writes and compare-and-set dates: concurrent completions converge. */
export async function rescheduleSubjects(userId: string, subjects?: string[], now = new Date(), completedNoteId?: string) {
  const filter = { userId, ...(subjects ? { subject: { $in: subjects } } : {}) }
  const readInputs = async () => {
    const [topics, context] = await Promise.all([Note.find(filter).sort({ _id: 1 }), schedulingContext(userId)])
    const fingerprint = JSON.stringify({ context, topics: topics.map(t => [t.id, t.subject, t.practiceCount, t.retentionHealth, t.baseIntervalDays, t.reviewCompletedAt, t.lastCompletedSessionId]) })
    return { topics, context, fingerprint }
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const { topics, context, fingerprint } = await readInputs()
    const today = calendarDay(now, context.timeZone)
    const scores = new Map([...new Set(topics.map(t => t.subject))].map(subject => [subject, subjectRetention(topics.filter(t => t.subject === subject)) ?? 0]))
    let conflicted = false
    for (const topic of topics) {
      if (topic.schedulingPolicyVersion !== SCHEDULING_POLICY_VERSION || topic.baseIntervalDays == null || !topic.reviewCompletedAt) continue
      if (topic.id !== completedNoteId && topic.nextReviewDate && topic.nextReviewDate <= dayDate(today)) continue
      const deadlines = context.deadlines.filter(d => !d.subject || d.subject === topic.subject)
      const interval = deadlineInterval(frequencyInterval(topic.baseIntervalDays, topic.retentionHealth, scores.get(topic.subject)!), today, deadlines)
      const proposed = addDays(calendarDay(topic.reviewCompletedAt, context.timeZone), interval)
      const nextReviewDate = dayDate(proposed < today ? today : proposed)
      const result = await Note.updateOne({ _id: topic._id, subject: topic.subject, lastCompletedSessionId: topic.lastCompletedSessionId ?? null, nextReviewDate: topic.nextReviewDate ?? null, retentionHealth: topic.retentionHealth }, { $set: { interval, nextReviewDate } })
      if (!result.matchedCount) conflicted = true
    }
    if (!conflicted && (await readInputs()).fingerprint === fingerprint) return
  }
  throw new ApiError(409, 'SCHEDULE_RETRY', 'Your results are saved. Retry to finish updating your revision schedule.')
}

export async function rescheduleSubject(userId: string, noteId: string, now = new Date(), justCompleted = false) {
  const note = await Note.findOne({ _id: noteId, userId }).orFail()
  await rescheduleSubjects(userId, [note.subject], now, justCompleted ? noteId : undefined)
  return Note.findOne({ _id: noteId, userId }).orFail()
}
