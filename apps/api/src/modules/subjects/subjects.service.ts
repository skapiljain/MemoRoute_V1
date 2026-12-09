import { estimateTopics, type RetentionEstimate } from '../analytics/retention-estimate.js'
import { User } from '../../models/User.js'
import { addDays, calendarDay, dayDate } from '../../shared/utils/calendar-day.js'
import { Subject } from '../../models/Subject.js'
import { subjectRetention } from '../analytics/frequency.service.js'
import { Note } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { serializeNote } from '../notes/notes.serializer.js'

export interface SubjectSummary {
  name: string
  topicCount: number
  resourceCount: number
  retentionEstimate: RetentionEstimate
  retentionScore: number | null
  ratedTopicCount: number
  dueTodayCount: number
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
  const asOf = new Date()
  const notes = await Note.find({ userId })
  const user = await User.findById(userId)
  const tomorrow = dayDate(addDays(calendarDay(new Date(), user?.calendarSettings?.timeZone ?? 'UTC'), 1))
  const topicsBySubject = new Map(topicCounts.map((item) => [item._id, item.count]))
  const resourcesBySubject = new Map(resourceCounts.map((item) => [item._id, item.count]))
  const registered = await Subject.find({ userId })
  const names = new Set<string>([...registered.map(s => s.name), ...noteSubjects, ...resourceSubjects])
  return [...names]
    .filter((name) => typeof name === 'string' && name.trim().length > 0)
    .sort((left, right) => left.localeCompare(right))
    .map((name) => ({
      name,
      retentionEstimate: estimateTopics(notes.filter(n => n.subject === name), asOf),
      retentionScore: subjectRetention(notes.filter(n => n.subject === name)),
      ratedTopicCount: notes.filter(n => n.subject === name && n.practiceCount > 0).length,
      dueTodayCount: notes.filter(n => n.subject === name && n.nextReviewDate && n.nextReviewDate < tomorrow).length,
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
    const registered = await Subject.exists({ userId: fromPublicUserId(publicUserId), name: normalized })
    if (!hasResources && !registered) throw new ApiError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.')
  }
  return notes.map(serializeNote)
}

export async function createSubject(publicUserId: string, name: string) {
  const userId = fromPublicUserId(publicUserId)
  if (await Note.exists({ userId, subject: name }) || await StudyMaterial.exists({ userId, subject: name })) throw new ApiError(409, 'SUBJECT_EXISTS', 'This subject already exists.')
  try { await Subject.create({ userId, name }) } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new ApiError(409, 'SUBJECT_EXISTS', 'This subject already exists.')
    throw error
  }
  return (await listSubjects(publicUserId)).find(s => s.name === name)!
}
