import { Subject } from '../../models/Subject.js'
import { Note } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { Evaluation } from '../../models/Evaluation.js'
import { PracticeSession } from '../../models/PracticeSession.js'
import { PipelineRun } from '../../models/PipelineRun.js'
import { ImportantDate } from '../../models/ImportantDate.js'
import { RetentionMemoryEvent } from '../../models/RetentionMemoryEvent.js'
import { ensureRetentionBaseline, recordRetention } from '../analytics/retention-history.service.js'
import { deleteAudioFile } from '../../shared/storage/audio-storage.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { toPublicNoteId } from '../../shared/utils/note-id.js'
import { toPublicEvalId } from '../../shared/utils/eval-id.js'

export async function deleteSubject(publicUserId: string, subject: string) {
  const name = subject.trim()
  if (!name || name.length > 120) throw new ApiError(400, 'VALIDATION_ERROR', 'A subject name of 1–120 characters is required.')
  const userId = fromPublicUserId(publicUserId)
  const [registered, notes, resources] = await Promise.all([
    Subject.exists({ userId, name }),
    Note.find({ userId, subject: name }).select('_id'),
    StudyMaterial.find({ userId, subject: name }),
  ])
  if (!registered && !notes.length && !resources.length) {
    throw new ApiError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.')
  }
  // Ordinary topic deletion keeps completed results. Include that archived data,
  // while leaving topics that have moved to another subject alone.
  const [pastNotes, pastSessions] = await Promise.all([
    RetentionMemoryEvent.distinct('noteId', { userId, subject: name }),
    PracticeSession.distinct('noteId', { userId, 'completionSummary.subject': name }),
  ])
  const archivedIds = [...new Map([...pastNotes, ...pastSessions].map(id => [id.toString(), id])).values()]
  const existingNotes = await Note.find({ userId, _id: { $in: archivedIds } }).select('_id')
  const existingIds = new Set(existingNotes.map(note => note.id))
  const noteIds = [...notes.map(note => note._id), ...archivedIds.filter(id => !existingIds.has(id.toString()))]
  const evaluations = await Evaluation.find({ userId, noteId: { $in: noteIds } }).select('_id audioUrl')
  // Also include legacy attachments whose subject label was not updated with their topic.
  const attachments = await StudyMaterial.find({ userId, noteId: { $in: noteIds } })
  const materials = [...new Map([...resources, ...attachments].map(item => [item.id, item])).values()]

  await ensureRetentionBaseline(userId.toString())
  // Keep inferred subjects discoverable until all cleanup and analytics work succeeds.
  await Subject.updateOne({ userId, name }, { $setOnInsert: { name } }, { upsert: true })
  try {
    // Keep every file reference until storage deletion succeeds, so retries can finish cleanup.
    const keys = new Set([
      ...materials.flatMap(item => item.storageKey ? [item.storageKey] : []),
      ...evaluations.flatMap(item => item.audioUrl ? [item.audioUrl] : []),
    ])
    for (const key of keys) await deleteAudioFile(key)
    await StudyMaterial.deleteMany({ userId, _id: { $in: materials.map(item => item._id) } })
    await PipelineRun.deleteMany({ userId, $or: [
      { kind: 'evaluation', refId: { $in: evaluations.map(item => toPublicEvalId(item._id)) } },
      { kind: 'note_index', refId: { $in: noteIds.map(toPublicNoteId) } },
    ] })
    await Evaluation.deleteMany({ userId, noteId: { $in: noteIds } })
    await PracticeSession.deleteMany({ userId, noteId: { $in: noteIds } })
    await ImportantDate.deleteMany({ userId, subject: name })
    await Note.deleteMany({ userId, _id: { $in: noteIds } })
    await Subject.deleteOne({ userId, name })
    // Membership tombstones preserve past curves and remove these topics from forecasts.
    await recordRetention(userId.toString(), 'Subject removed')
  } catch {
    await Subject.updateOne({ userId, name }, { $setOnInsert: { name } }, { upsert: true })
    throw new ApiError(503, 'SUBJECT_DELETE_INCOMPLETE', 'The subject could not be fully deleted. Some contents may already be removed. Please retry.')
  }
  return { success: true, deletedSubject: name, deletedTopicCount: notes.length, deletedResourceCount: materials.length }
}
