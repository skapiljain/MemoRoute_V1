import { Note } from '../../models/Note.js'
import { User } from '../../models/User.js'
import { ImportantDate } from '../../models/ImportantDate.js'
import { applyReviewAfterEvaluation, applyExamModeCompression, applyImportantDateCompression, type CalendarContext } from './spaced-repetition.service.js'
import type { FeynmanEvaluationResponse } from '../evaluations/evaluations.schemas.js'

export function frequencyInterval(base: number, retention: number, subject: number): number {
  const cap = retention < 40 ? 1 : retention < 60 ? 2 : retention < 75 ? 4 : retention < 90 ? 10 : 30
  const factor = subject < 50 ? .75 : subject < 70 ? .85 : subject < 85 ? .95 : 1
  return Math.max(1, Math.ceil(Math.min(base, cap) * factor))
}
export function subjectRetention(notes: Array<{ practiceCount: number; retentionHealth: number }>): number | null {
  const rated = notes.filter(n => n.practiceCount > 0)
  return rated.length ? Math.round(rated.reduce((sum, n) => sum + n.retentionHealth, 0) / rated.length) : null
}
export async function completeRevision(userId: string, noteId: string, sessionId: string, answers: FeynmanEvaluationResponse[], now = new Date()) {
  const note = await Note.findOne({ _id: noteId, userId })
  if (!note) throw new Error('Topic no longer exists')
  if (note.lastCompletedSessionId !== sessionId) {
    const mean = (key: 'lectorScore' | 'correctness' | 'clarity' | 'completeness') => answers.reduce((sum, a) => sum + a[key], 0) / answers.length
    const scores = { lectorScore: mean('lectorScore'), correctness: mean('correctness'), clarity: mean('clarity'), completeness: mean('completeness') }
    const review = applyReviewAfterEvaluation({ easinessFactor: note.easinessFactor, interval: note.baseIntervalDays ?? note.interval, repetition: note.repetition }, scores, { studyMode: 'skill' }, now)
    await Note.updateOne({ _id: note._id, lastCompletedSessionId: { $ne: sessionId } }, {
      $set: { retentionHealth: review.retentionHealth, lectorScore: scores.lectorScore, easinessFactor: review.easinessFactor, repetition: review.repetition, baseIntervalDays: review.interval, reviewCompletedAt: now, lastPracticed: now, lastCompletedSessionId: sessionId },
      $inc: { practiceCount: 1 },
    })
  }
  return rescheduleSubject(userId, noteId, now, true)
}

export async function rescheduleSubject(userId: string, noteId: string, now = new Date(), justCompleted = false) {
  const note = await Note.findOne({ _id: noteId, userId }).orFail()
  const topics = await Note.find({ userId, subject: note.subject })
  const subject = subjectRetention(topics) ?? 0
  const user = await User.findById(userId)
  const today = new Date(now.toISOString().slice(0, 10) + 'T00:00:00Z')
  const deadline = await ImportantDate.findOne({ userId, subject: note.subject, date: { $gte: today }, priority: { $in: ['high', 'medium'] } }).sort({ date: 1 })
  const calendar: CalendarContext = { studyMode: user?.calendarSettings?.studyMode ?? 'skill', examTargetDate: user?.calendarSettings?.examTargetDate }
  for (const topic of topics) {
    if (topic.baseIntervalDays == null || !topic.reviewCompletedAt) continue
    if ((!justCompleted || topic._id.toString() !== noteId) && topic.nextReviewDate && topic.nextReviewDate <= today) continue
    let interval = frequencyInterval(topic.baseIntervalDays, topic.retentionHealth, subject)
    interval = applyExamModeCompression(interval, calendar, now)
    interval = applyImportantDateCompression(interval, deadline?.date, now)
    const next = new Date(topic.reviewCompletedAt.toISOString().slice(0, 10) + 'T00:00:00Z')
    next.setUTCDate(next.getUTCDate() + interval)
    await Note.updateOne({ _id: topic._id, lastCompletedSessionId: topic.lastCompletedSessionId }, { $set: { interval, nextReviewDate: next } })
  }
  return Note.findById(noteId).orFail()
}
