import { PracticeSession } from '../../models/PracticeSession.js'
import type { NoteDocument } from '../../models/Note.js'

/** Preserve the labels we still know before a rename/move/deletion of legacy topics. */
export async function preserveCompletionLabels(note: NoteDocument) {
  const sessions = await PracticeSession.find({ userId: note.userId, noteId: note._id, active: false, completedAt: { $exists: true }, completionSummary: { $exists: false } })
  for (const session of sessions) {
    const answers = Object.values(session.responses ?? {}) as Array<{ correctness: number; clarity: number; completeness: number }>
    const retentionScore = answers.length ? Math.round(answers.reduce((sum, a) => sum + .5 * a.correctness + .3 * a.clarity + .2 * a.completeness, 0) / answers.length) : undefined
    await PracticeSession.updateOne({ _id: session._id, completionSummary: { $exists: false } }, { $set: { completionSummary: { title: note.title, subject: note.subject, retentionScore } } })
  }
}
