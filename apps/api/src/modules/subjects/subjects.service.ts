import { Note } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { serializeNote } from '../notes/notes.serializer.js'

export interface SubjectSummary {
  name: string
  topicCount: number
  resourceCount: number
}

export async function listSubjects(publicUserId: string): Promise<SubjectSummary[]> {
  const userId = fromPublicUserId(publicUserId)
  const [noteSubjects, resourceSubjects, topicCounts, resourceCounts] = await Promise.all([
    Note.distinct('subject', { userId }),
    StudyMaterial.distinct('subject', { userId }),
    Note.aggregate<{ _id: string; count: number }>([
      { $match: { userId } },
      { $group: { _id: '$subject', count: { $sum: 1 } } },
    ]),
    StudyMaterial.aggregate<{ _id: string; count: number }>([
      { $match: { userId } },
      { $group: { _id: '$subject', count: { $sum: 1 } } },
    ]),
  ])
  const topicsBySubject = new Map(topicCounts.map((item) => [item._id, item.count]))
  const resourcesBySubject = new Map(resourceCounts.map((item) => [item._id, item.count]))
  const names = new Set<string>([...noteSubjects, ...resourceSubjects])
  return [...names]
    .filter((name) => typeof name === 'string' && name.trim().length > 0)
    .sort((left, right) => left.localeCompare(right))
    .map((name) => ({
      name,
      topicCount: topicsBySubject.get(name) ?? 0,
      resourceCount: resourcesBySubject.get(name) ?? 0,
    }))
}

export async function listSubjectTopics(publicUserId: string, subject: string) {
  const normalized = subject.trim()
  const notes = await Note.find({
    userId: fromPublicUserId(publicUserId),
    subject: normalized,
  }).sort({ updatedAt: -1 })
  if (!notes.length) {
    const hasResources = await StudyMaterial.exists({
      userId: fromPublicUserId(publicUserId),
      subject: normalized,
    })
    if (!hasResources) throw new ApiError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.')
  }
  return notes.map(serializeNote)
}
