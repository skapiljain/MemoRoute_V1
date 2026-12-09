import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import { RetentionMemoryEvent } from '../src/models/RetentionMemoryEvent.js'
import { RetentionSnapshot } from '../src/models/RetentionSnapshot.js'
import { estimateMemory, estimateTopic, estimateTopics, initialMemory } from '../src/modules/analytics/retention-estimate.js'
import { estimatedHistory, recordMemoryReview, syncMemoryMembership } from '../src/modules/analytics/retention-memory.service.js'
import { getRetentionHistory, recordRetention } from '../src/modules/analytics/retention-history.service.js'
import { completeRevision } from '../src/modules/analytics/frequency.service.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

const day = (days: number) => new Date(Date.UTC(2030, 0, 1) + days * 86400000)
const anchor = { score: 80, anchorAt: day(0), halfLifeDays: 7, source: 'test', modelVersion: 'half-life-v1' }

describe('Half-life memory estimates', () => {
  it.each([[0,80],[7,40],[14,20],[3.5,80 / Math.sqrt(2)],[-1,80],[10000,0]])('projects elapsed days %s without overshoot', (elapsed, expected) => {
    expect(estimateMemory(anchor, day(elapsed))).toBeCloseTo(expected, 8)
  })
  it('keeps zero scores and excludes never-tested defaults from unrounded topic averages', () => {
    const tested = { practiceCount: 1, retentionHealth: 80, memoryState: anchor }
    const untested = { practiceCount: 0, retentionHealth: 70 }
    expect(estimateTopic(untested, day(7)).score).toBeNull()
    expect(estimateTopics([tested, untested, { ...tested, retentionHealth: 0, memoryState: { ...anchor, score: 0 } }], day(7)).score).toBe(20)
    expect(estimateMemory({ ...anchor, halfLifeDays: 14 }, day(7))).toBeGreaterThan(estimateMemory(anchor, day(7)))
  })
  it('does not fabricate a reliable review timestamp from legacy date-only metadata', () => {
    expect(initialMemory({ practiceCount: 1, retentionHealth: 80, lastPracticed: day(-40) }, day(0)).anchorAt).toEqual(day(0))
  })
})

describe('Retention memory persistence and history', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })
  async function fixture() {
    const user = await registerTestUser(app)
    const topic = await createTestNote(app, user)
    const uid = fromPublicUserId(user.user.id).toString()
    const id = fromPublicNoteId(topic.id)
    await Note.updateOne({ _id: id }, { $set: { practiceCount: 1, retentionHealth: 80, baseIntervalDays: 7, reviewCompletedAt: day(0) } })
    return { user, uid, id }
  }
  it('migrates once, decays without cron, and leaves measured scores, counts and review dates unchanged', async () => {
    const { uid, id } = await fixture()
    const before = await Note.findById(id).orFail()
    await syncMemoryMembership(uid, day(0)); await syncMemoryMembership(uid, day(5))
    expect(await RetentionMemoryEvent.countDocuments({ userId: uid })).toBe(1)
    const note = await Note.findById(id).orFail()
    expect(estimateTopic(note, day(7)).score).toBe(40)
    expect(note.retentionHealth).toBe(80); expect(note.nextReviewDate).toEqual(before.nextReviewDate)
    expect(note.practiceCount).toBe(before.practiceCount); expect(note.baseIntervalDays).toBe(before.baseIntervalDays)
    const history = await getRetentionHistory(uid, '7', undefined, day(14))
    expect(history.current.overall).toBe(80)
    expect(history.retentionEstimate.score).toBe(20)
    expect(history.estimatedPoints[0]!.score).toBeCloseTo(80 * 2 ** (-8/7), 2)
    expect(history.estimatedPoints.at(-1)!.score).toBe(20)
    expect(history.estimatedChange).toBeCloseTo(20 - 80 * 2 ** (-8/7), 2)
    expect(history.subjects.find(s => s.name === 'Computer Science')?.estimatedChange).toBe(history.estimatedChange)
    expect(history.estimatedPoints.length).toBeGreaterThanOrEqual(600)
    for (let i=1;i<history.estimatedPoints.length;i++) expect(history.estimatedPoints[i]!.score!).toBeLessThanOrEqual(history.estimatedPoints[i-1]!.score!)
    const other = await Note.create({ userId: uid, title: 'Other subject review', subject: 'Other', content: 'Other studied material', practiceCount: 1, retentionHealth: 60 })
    await recordMemoryReview(other, 'other-subject-review', day(3))
    const selected = await estimatedHistory(uid, day(0), day(7), 'Computer Science')
    expect(selected.estimatedPoints.filter(p => p.kind === 'review')).toHaveLength(0)
    expect(selected.estimatedPoints.at(-1)!.score).toBe(40)
  })
  it('uses activation time for unknown legacy baselines and keeps it stable on a later migration', async () => {
    const { uid, id } = await fixture()
    await Note.updateOne({ _id: id }, { $unset: { reviewCompletedAt: 1 }, $set: { lastPracticed: day(-100) } })
    await syncMemoryMembership(uid, day(0)); await syncMemoryMembership(uid, day(7))
    const note = await Note.findById(id).orFail()
    expect(note.memoryState?.anchorAt).toEqual(day(0))
    expect(estimateTopic(note, day(7)).score).toBe(40)
  })
  it('recovers a reliable legacy assessment rather than re-decaying a mutated stored grade', async () => {
    const { uid, id, user } = await fixture()
    const response = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers: { authorization: `Bearer ${user.token}` }, payload: { noteId: `note_${id}`, explanationText: 'Smaller keys are on the left of a binary search tree and larger keys on the right.' } })
    expect(response.statusCode).toBe(200)
    await Note.updateOne({ _id: id }, { $unset: { memoryState: 1 }, $set: { retentionHealth: 2 } })
    await RetentionMemoryEvent.deleteMany({ userId: uid })
    await syncMemoryMembership(uid, day(0))
    const note = await Note.findById(id).orFail()
    expect(note.memoryState?.score).toBe(response.json().updatedNoteState.retentionHealth)
    expect(note.memoryState?.anchorAt.getTime()).toBeLessThan(day(0).getTime())
    expect(note.retentionHealth).toBe(2)
  })
  it('deduplicates concurrent review events and retry timestamps while preserving a newer anchor', async () => {
    const { uid, id } = await fixture()
    const note = await Note.findById(id).orFail()
    await Promise.all(Array.from({ length: 6 }, () => recordMemoryReview(note, 'same-completion', day(7))))
    await recordMemoryReview(note, 'same-completion', day(12))
    expect(await RetentionMemoryEvent.countDocuments({ userId: uid, eventKey: 'review:same-completion' })).toBe(1)
    expect((await Note.findById(id))!.memoryState?.anchorAt).toEqual(day(7))
    await recordMemoryReview(note, 'newer-completion', day(14))
    await recordMemoryReview(note, 'old-late-completion', day(8))
    expect((await Note.findById(id))!.memoryState?.anchorAt).toEqual(day(14))
  })
  it('preserves subject history across moves/deletion without resetting memory age', async () => {
    const { uid, id } = await fixture()
    await syncMemoryMembership(uid, day(0))
    await Note.updateOne({ _id: id }, { $set: { subject: 'New subject', title: 'Renamed topic' } })
    await syncMemoryMembership(uid, day(3))
    const old = await estimatedHistory(uid, day(0), day(4), 'Computer Science')
    expect(old.estimatedPoints.at(-1)?.score).toBeNull()
    const moved = await estimatedHistory(uid, day(0), day(4), 'New subject')
    expect(moved.estimatedPoints.at(-1)?.score).toBeCloseTo(80 * 2 ** (-4/7), 2)
    expect((await Note.findById(id))!.memoryState?.anchorAt).toEqual(day(0))
    await Note.deleteOne({ _id: id }); await syncMemoryMembership(uid, day(5)); await syncMemoryMembership(uid, day(6))
    const deleted = await estimatedHistory(uid, day(0), day(7), 'New subject')
    expect(deleted.estimatedPoints.at(-1)?.score).toBeNull()
    expect(await RetentionMemoryEvent.countDocuments({ userId: uid, kind: 'delete' })).toBe(1)
    expect(deleted.estimatedPoints.some(p => p.score !== null)).toBe(true)
  })
  it('records no curve for an untested user and scopes memory history to its owner', async () => {
    const { uid } = await fixture(); await syncMemoryMembership(uid, day(0))
    const other = await registerTestUser(app, { email: 'memory-other@test.com' })
    const result = await app.inject({ method: 'GET', url: '/api/v1/analytics/retention?range=all', headers: { authorization: `Bearer ${other.token}` } })
    expect(result.statusCode).toBe(200); expect(result.json().estimatedPoints).toEqual([])
    expect(result.json().revisionPoints).toEqual([]); expect(result.json().forecastPoints).toEqual([])
    expect(result.json().retentionEstimate.score).toBeNull()
  })
  it('aligns revision checkpoints with the post-review aggregate while preserving last-grade history', async () => {
    const { uid, id } = await fixture()
    await Note.create({ userId: uid, title: 'Second topic', subject: 'Computer Science', content: 'B', practiceCount: 1, retentionHealth: 80, baseIntervalDays: 7, reviewCompletedAt: day(0) })
    const foreign = await Note.create({ userId: uid, title: 'Other subject', subject: 'Other', content: 'C', practiceCount: 1, retentionHealth: 90, baseIntervalDays: 14, reviewCompletedAt: day(0) })
    await syncMemoryMembership(uid, day(0))
    await recordMemoryReview(foreign, 'other-review', day(3))
    const answers = [{ correctness: 80, clarity: 80, completeness: 80, lectorScore: 8 }] as Parameters<typeof completeRevision>[3]
    await completeRevision(uid, id.toString(), 'aggregate-review', answers, day(7))
    await recordRetention(uid, 'Completed test', 'aggregate-review', day(7))
    const history = await getRetentionHistory(uid, 'all', 'Computer Science', day(7))
    // The reviewed topic is 80; the other topic has aged to 40. Their aggregate is 60.
    expect(history.points.at(-1)?.score).toBe(80)
    expect(history.revisionPoints).toHaveLength(1)
    expect(history.revisionPoints[0]).toMatchObject({ at: day(7).toISOString(), score: 60, rated: 2, kind: 'review' })
    expect(history.revisionPoints[0]?.reason).toContain('Retention at revision')
    expect(history.estimatedPoints.find(p => p.kind === 'review')).toMatchObject({ at: history.revisionPoints[0]?.at, score: history.revisionPoints[0]?.score, rated: 2 })
    expect(history.retentionEstimate.score).toBe(60)
    expect(history.forecastPoints[0]).toMatchObject({ at: day(7).toISOString(), score: 60, rated: 2, kind: 'forecast' })
    expect(history.forecastPoints.at(-1)).toMatchObject({ at: day(14).toISOString(), score: 30 })
  })
  it('forecasts only future time without fabricating earlier estimates or writing review state', async () => {
    const { uid, id } = await fixture()
    await syncMemoryMembership(uid, day(7))
    const before = await Note.findById(id).orFail()
    const eventCount = await RetentionMemoryEvent.countDocuments({ userId: uid })
    const snapshotCount = await RetentionSnapshot.countDocuments({ userId: uid })
    const history = await getRetentionHistory(uid, 'all', undefined, day(7))
    expect(history.estimatedPoints.every(p => p.at === day(7).toISOString())).toBe(true)
    expect(history.revisionPoints).toEqual([])
    expect(history.forecastPoints).toHaveLength(169)
    expect(history.forecastPoints[0]?.score).toBe(history.retentionEstimate.score)
    expect(history.forecastPoints[0]?.score).toBe(40)
    expect(history.forecastPoints.at(-1)).toMatchObject({ at: day(14).toISOString(), score: 20 })
    for (let i = 0; i < history.forecastPoints.length; i++) {
      const point = history.forecastPoints[i]!
      expect(point.kind).toBe('forecast'); expect(point.reason).toContain('assuming no more revisions')
      expect(Date.parse(point.at)).toBe(day(7).getTime() + i * 3_600_000)
      if (i > 0) expect(point.score).toBeLessThanOrEqual(history.forecastPoints[i - 1]!.score)
    }
    const after = await Note.findById(id).orFail()
    expect(after.toObject()).toEqual(before.toObject())
    expect(await RetentionMemoryEvent.countDocuments({ userId: uid })).toBe(eventCount)
    expect(await RetentionSnapshot.countDocuments({ userId: uid })).toBe(snapshotCount)
    expect((await getRetentionHistory(uid, 'all', 'Missing', day(7))).forecastPoints).toEqual([])
  })
  it('keeps zero-valued forecasts and excludes never-tested defaults', async () => {
    const { uid, id } = await fixture()
    await Note.updateOne({ _id: id }, { $set: { retentionHealth: 0 } })
    await Note.create({ userId: uid, title: 'Untested', subject: 'Computer Science', content: 'D', retentionHealth: 70 })
    await syncMemoryMembership(uid, day(0))
    const history = await getRetentionHistory(uid, 'all', 'Computer Science', day(7))
    expect(history.forecastPoints).toHaveLength(169)
    expect(history.forecastPoints.every(p => p.score === 0 && p.rated === 1)).toBe(true)
  })
  it('writes one real completion anchor with the existing schedule and does not re-finalize it on retry', async () => {
    const { uid, id } = await fixture()
    const answers = [{ correctness: 80, clarity: 80, completeness: 80, lectorScore: 8 }] as Parameters<typeof completeRevision>[3]
    await Note.updateOne({ _id: id }, { $set: { memoryState: { ...anchor, anchorAt: day(30), source: 'legacy-baseline' } } })
    const completed = await completeRevision(uid, id.toString(), 'memory-completion', answers, day(0))
    const date = completed.nextReviewDate
    expect(completed.memoryState?.score).toBe(80)
    expect(completed.memoryState?.halfLifeDays).toBe(completed.baseIntervalDays)
    await completeRevision(uid, id.toString(), 'memory-completion', answers, day(3))
    const after = await Note.findById(id).orFail()
    expect(after.memoryState?.anchorAt).toEqual(day(0)); expect(after.practiceCount).toBe(2)
    // Retry can reconcile the schedule, but inactivity reads themselves never write it.
    const priorDate = after.nextReviewDate
    await getRetentionHistory(uid, 'all', undefined, day(7))
    expect((await Note.findById(id))!.nextReviewDate).toEqual(priorDate)
    expect(date).toBeTruthy()
    expect(await RetentionMemoryEvent.countDocuments({ userId: uid, eventKey: 'review:memory-completion' })).toBe(1)
  })
})
