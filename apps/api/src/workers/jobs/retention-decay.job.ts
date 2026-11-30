import { ensureRetentionBaseline, recordRetention } from '../../modules/analytics/retention-history.service.js'
import { rescheduleSubject } from '../../modules/analytics/frequency.service.js'
import { Note } from '../../models/Note.js'

function startOfTodayUtc(referenceDate = new Date()): Date {
  return new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate()),
  )
}

export interface RetentionDecayResult {
  notesUpdated: number
}

export async function runRetentionDecayJob(referenceDate = new Date()): Promise<RetentionDecayResult> {
  const todayStart = startOfTodayUtc(referenceDate)
  const overdueNotes = await Note.find({
    nextReviewDate: { $lt: todayStart },
    retentionHealth: { $gt: 0 },
    // Completed-test scores are snapshots; only legacy notes use daily decay.
    lastCompletedSessionId: { $exists: false },
  })

  let notesUpdated = 0
  const changedSubjects = new Map<string, { userId: string; noteId: string }>()

  for (const note of overdueNotes) {
    if (!note.nextReviewDate) continue

    const overdueMs = todayStart.getTime() - note.nextReviewDate.getTime()
    const daysOverdue = Math.max(1, Math.ceil(overdueMs / (1000 * 60 * 60 * 24)))
    const nextHealth = Math.max(0, note.retentionHealth - daysOverdue * 5)

    if (nextHealth !== note.retentionHealth) {
      await ensureRetentionBaseline(note.userId.toString())
      note.retentionHealth = nextHealth
      await note.save()
      notesUpdated += 1
      changedSubjects.set(`${note.userId}:${note.subject}`, { userId: note.userId.toString(), noteId: note.id })
    }
  }

  for (const item of changedSubjects.values()) await rescheduleSubject(item.userId, item.noteId, referenceDate)
  for (const userId of new Set([...changedSubjects.values()].map(item => item.userId))) await recordRetention(userId, 'System retention adjustment')
  return { notesUpdated }
}
