import { RetentionMemoryEvent } from '../src/models/RetentionMemoryEvent.js'
import { RetentionSnapshot } from '../src/models/RetentionSnapshot.js'
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { frequencyInterval, subjectRetention, completeRevision } from '../src/modules/analytics/frequency.service.js'
import { getRetentionHistory } from '../src/modules/analytics/retention-history.service.js'
import { Note } from '../src/models/Note.js'
import { Evaluation } from '../src/models/Evaluation.js'
import { PracticeSession } from '../src/models/PracticeSession.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'
import * as ports from '../src/shared/ports/index.js'

describe('Revision frequency', () => {
  it('caps intervals monotonically and excludes untested topics without discarding zero scores', () => {
    expect([0, 39, 40, 59, 60, 74, 75, 89, 90, 100].map(s => frequencyInterval(100, s, 100))).toEqual([1,1,2,2,4,4,10,10,30,30])
    expect(frequencyInterval(30, 100, 30)).toBe(23)
    expect(frequencyInterval(30, 100, 60)).toBe(26)
    expect(frequencyInterval(30, 100, 80)).toBe(29)
    expect(subjectRetention([{ practiceCount: 0, retentionHealth: 70 }])).toBeNull()
    expect(subjectRetention([{ practiceCount: 1, retentionHealth: 0 }, { practiceCount: 1, retentionHealth: 80 }, { practiceCount: 0, retentionHealth: 70 }])).toBe(40)
  })
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })
  it('resumes a partial test and schedules once after completion, including duplicate retries', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    const headers = { authorization: `Bearer ${owner.token}` }
    const before = await Note.findById(fromPublicNoteId(topic.id)).orFail()
    const start = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    const session = start.json()
    const send = (questionId: string) => app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload: { noteId: topic.id, questionId, sessionId: session.sessionId, explanationText: 'Smaller tree values go left and larger values go right.' } })
    const first = await send(session.questions[0].id)
    expect(first.statusCode).toBe(200)
    const partial = await Note.findById(before._id).orFail()
    expect(partial.practiceCount).toBe(0)
    expect(partial.memoryState).toBeUndefined()
    expect(await RetentionMemoryEvent.countDocuments({ noteId: before._id })).toBe(0)
    expect(await RetentionSnapshot.countDocuments({ eventKey: session.sessionId })).toBe(0)
    expect(partial.nextReviewDate).toEqual(before.nextReviewDate)
    const active = await app.inject({ method: 'GET', url: `/api/v1/notes/${topic.id}/practice-session/active`, headers })
    expect(Object.keys(active.json().responses)).toHaveLength(1)
    expect((await send(session.questions[0].id)).json().evaluationId).toBe(first.json().evaluationId)
    // Recover an answer whose evaluation was saved before the session response update.
    await PracticeSession.updateOne({ _id: session.sessionId }, { $set: { responses: {} } })
    expect((await send(session.questions[0].id)).json().evaluationId).toBe(first.json().evaluationId)
    expect(await Evaluation.countDocuments({ sessionId: session.sessionId })).toBe(1)
    expect((await send(session.questions[1].id)).statusCode).toBe(200)
    const last = await send(session.questions[2].id)
    expect(last.statusCode).toBe(200)
    expect(last.json().updatedNoteState.practiceCount).toBe(1)
    expect(last.json().updatedNoteState.retentionHealth).toBe(66)
    const completed = await Note.findById(before._id).orFail()
    expect(completed.repetition).toBe(1)
    expect(completed.baseIntervalDays).toBe(4)
    expect(completed.memoryState?.score).toBe(66)
    expect(completed.memoryState?.anchorAt).toEqual(completed.reviewCompletedAt)
    // Both series use the real completion instant, including immediate reads and retries.
    const snapshot = await RetentionSnapshot.findOne({ eventKey: session.sessionId }).orFail()
    expect(snapshot.at).toEqual(completed.reviewCompletedAt)
    const history = await getRetentionHistory(completed.userId.toString(), 'all', completed.subject, completed.reviewCompletedAt!)
    expect(history.points.find(p => p.reason === 'Completed test')).toMatchObject({ at: completed.reviewCompletedAt!.toISOString(), score: 66 })
    expect(history.estimatedPoints.find(p => p.kind === 'review')).toMatchObject({ at: completed.reviewCompletedAt!.toISOString(), score: 66 })
    expect(history.revisionPoints).toHaveLength(1)
    expect(history.revisionPoints[0]).toMatchObject({ at: completed.reviewCompletedAt!.toISOString(), score: 66 })
    expect(history.forecastPoints[0]).toMatchObject({ at: completed.reviewCompletedAt!.toISOString(), score: 66 })
    expect(history.retentionEstimate.score).toBe(66)
    expect(await Evaluation.countDocuments({ sessionId: session.sessionId })).toBe(3)
    expect((await send(session.questions[2].id)).statusCode).toBe(200)
    expect((await Note.findById(before._id))!.repetition).toBe(1)
    expect((await Note.findById(before._id))!.memoryState?.anchorAt).toEqual(completed.memoryState?.anchorAt)
    expect((await RetentionSnapshot.findById(snapshot._id))!.at).toEqual(completed.reviewCompletedAt)
    expect(await RetentionMemoryEvent.countDocuments({ eventKey: `review:${session.sessionId}` })).toBe(1)
    const subjects = await app.inject({ method: 'GET', url: '/api/v1/subjects', headers })
    expect(subjects.json()[0]).toMatchObject({ retentionScore: 66, ratedTopicCount: 1 })
    // A replay of an old test must never apply it again after a newer test.
    await Note.updateOne({ _id: before._id }, { $set: { lastCompletedSessionId: 'newer-test', repetition: 2 } })
    await send(session.questions[0].id)
    expect((await Note.findById(before._id))!.repetition).toBe(2)
    expect((await PracticeSession.findById(session.sessionId))!.active).toBe(false)
    expect(await RetentionSnapshot.countDocuments({ eventKey: session.sessionId })).toBe(1)
  })
  it('keeps failed answers and foreign sessions from changing revision state', async () => {
    const owner = await registerTestUser(app)
    const other = await registerTestUser(app, { email: 'other-frequency@test.com' })
    const topic = await createTestNote(app, owner)
    const headers = { authorization: `Bearer ${owner.token}` }
    const session = (await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })).json()
    const payload = { noteId: topic.id, sessionId: session.sessionId, questionId: session.questions[0].id, explanationText: 'Test answer' }
    expect((await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers: { authorization: `Bearer ${other.token}` }, payload })).statusCode).toBe(404)
    vi.mocked(ports.createLLMProvider().evaluateFeynman).mockRejectedValueOnce(new Error('Provider unavailable'))
    expect((await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload })).statusCode).toBe(500)
    expect((await Note.findById(fromPublicNoteId(topic.id)))!.practiceCount).toBe(0)
    expect(Object.keys((await PracticeSession.findById(session.sessionId))!.responses)).toHaveLength(0)
  })
  it('adjusts pending topics but retains overdue and legacy dates', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    const first = await Note.findById(fromPublicNoteId(topic.id)).orFail()
    const now = new Date('2026-12-01T12:00:00Z')
    const pending = await Note.create({ userId: first.userId, title: 'Pending', subject: first.subject, content: 'A', practiceCount: 1, retentionHealth: 95, baseIntervalDays: 30, schedulingPolicyVersion: 2, reviewCompletedAt: now, nextReviewDate: new Date('2026-12-31'), lastCompletedSessionId: 'prior' })
    const overdue = await Note.create({ userId: first.userId, title: 'Overdue', subject: first.subject, content: 'A', practiceCount: 1, retentionHealth: 0, baseIntervalDays: 10, reviewCompletedAt: new Date('2026-11-01'), nextReviewDate: new Date('2026-11-11') })
    const answer = { lectorScore: 0, correctness: 0, clarity: 0, completeness: 0 } as any
    await completeRevision(first.userId.toString(), first.id, 'completed', [answer], now)
    expect((await Note.findById(pending._id))!.interval).toBe(23)
    expect((await Note.findById(overdue._id))!.nextReviewDate).toEqual(overdue.nextReviewDate)
    expect((await Note.findById(first._id))!.interval).toBe(1)
  })
  it('recovers a finalization failure without another evaluation or a second schedule increment', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    const headers = { authorization: `Bearer ${owner.token}` }
    const start = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    const session = start.json()
    const send = (questionId: string) => app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload: { noteId: topic.id, sessionId: session.sessionId, questionId, explanationText: 'The smaller values go left and larger values go right.' } })
    await send(session.questions[0].id)
    await send(session.questions[1].id)
    vi.spyOn(Evaluation, 'updateMany').mockImplementationOnce(() => { throw new Error('Temporary storage failure') })
    const failed = await send(session.questions[2].id)
    expect(failed.statusCode).toBe(503)
    expect(failed.json().error.code).toBe('SCHEDULE_FINALIZATION_PENDING')
    expect((await Note.findById(fromPublicNoteId(topic.id)))!.practiceCount).toBe(1)
    expect(Object.keys((await PracticeSession.findById(session.sessionId))!.responses)).toHaveLength(3)
    const retried = await send(session.questions[2].id)
    expect(retried.statusCode).toBe(200)
    expect((await Note.findById(fromPublicNoteId(topic.id)))!.practiceCount).toBe(1)
    expect(ports.createLLMProvider().evaluateFeynman).toHaveBeenCalledTimes(3)
    const completed = await PracticeSession.findById(session.sessionId)
    expect(completed!.active).toBe(false)
    expect(completed!.completionSummary?.retentionScore).toBe(66)
    expect(await RetentionSnapshot.countDocuments({ eventKey: session.sessionId })).toBe(1)
  })

})
