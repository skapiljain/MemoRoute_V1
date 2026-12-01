import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Types } from 'mongoose'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { registerTestUser } from './helpers/auth.js'
import { Note } from '../src/models/Note.js'
import { User } from '../src/models/User.js'
import { ImportantDate } from '../src/models/ImportantDate.js'
import { PracticeSession } from '../src/models/PracticeSession.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { toPublicNoteId } from '../src/shared/utils/note-id.js'
import { calendarDay, calendarDayStart, addDays, dayDate } from '../src/shared/utils/calendar-day.js'
import { scoreInterval, deadlineInterval } from '../src/modules/analytics/revision-policy.js'
import { completeRevision, rescheduleSubjects } from '../src/modules/analytics/frequency.service.js'
import { listRevisions, forecastDates } from '../src/modules/calendar/revisions.service.js'
import type { FeynmanEvaluationResponse } from '../src/modules/evaluations/evaluations.schemas.js'

const now = new Date('2026-12-01T06:00:00Z')
const answer = (score: number) => ({ correctness: score, clarity: score, completeness: score, lectorScore: score / 10 }) as FeynmanEvaluationResponse
const sessionId = () => new Types.ObjectId().toString()

describe('Dynamic revisions for every subject', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })

  async function owner() {
    const auth = await registerTestUser(app)
    const userId = fromPublicUserId(auth.user.id)
    await User.updateOne({ _id: userId }, { $set: { calendarSettings: { studyMode: 'skill', timeZone: 'Asia/Kolkata' } } })
    return { ...auth, userId, headers: { authorization: `Bearer ${auth.token}` } }
  }
  const topic = (userId: Types.ObjectId, subject: string, title = 'Topic') => Note.create({ userId, subject, title, content: 'Study material', nextReviewDate: dayDate('2026-12-02') })

  it('uses score bands immediately and expands only after real strong reviews', () => {
    expect([0, 39, 40, 59, 60, 74, 75, 89, 90, 100].map(s => scoreInterval(s))).toEqual([1, 1, 2, 2, 4, 4, 7, 7, 14, 14])
    expect(scoreInterval(94, 14)).toBe(28)
    expect(scoreInterval(94, 28)).toBe(30)
    expect(scoreInterval(82, 7)).toBe(10)
    expect(scoreInterval(55, 30)).toBe(2)
    expect(scoreInterval(32, 30)).toBe(1)
  })

  it('uses local calendar days at India midnight and across DST/year boundaries', () => {
    expect(calendarDay(new Date('2026-11-30T19:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-01')
    expect(calendarDayStart('2026-12-01', 'Asia/Kolkata').toISOString()).toBe('2026-11-30T18:30:00.000Z')
    const spring = calendarDayStart('2026-03-09', 'America/New_York').getTime() - calendarDayStart('2026-03-08', 'America/New_York').getTime()
    const fall = calendarDayStart('2026-11-02', 'America/New_York').getTime() - calendarDayStart('2026-11-01', 'America/New_York').getTime()
    expect(spring / 3600000).toBe(23)
    expect(fall / 3600000).toBe(25)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('compresses gaps near deadlines rather than treating every future exam as tomorrow', () => {
    expect(deadlineInterval(14, '2026-12-01', [{ date: '2027-02-01', kind: 'exam' }])).toBe(14)
    expect(deadlineInterval(14, '2026-12-01', [{ date: '2026-12-10', kind: 'exam' }])).toBe(3)
    expect(deadlineInterval(14, '2026-12-01', [{ date: '2026-11-30', kind: 'exam' }])).toBe(14)
    expect(deadlineInterval(14, '2026-12-01', [{ date: '2026-12-02', kind: 'important' }])).toBe(1)
    expect(forecastDates('2026-12-07', 6, '2026-12-01', '2026-12-31', [])).toEqual(['2026-12-13', '2026-12-19', '2026-12-25', '2026-12-31'])
  })

  it('reproduces the example for any subject and keeps forecasts read-only', async () => {
    const user = await owner()
    for (const subject of ['SPM', 'Biology']) {
      const topics = await Promise.all([32, 55, 82, 94].map(score => topic(user.userId, subject, `Score ${score}`)))
      for (const [i, score] of [32, 55, 82, 94].entries()) await completeRevision(user.userId.toString(), topics[i]!.id, sessionId(), [answer(score)], now)
      const saved = await Note.find({ userId: user.userId, subject }).sort({ title: 1 })
      expect(saved.map(n => n.nextReviewDate!.toISOString().slice(0, 10))).toEqual(['2026-12-02', '2026-12-03', '2026-12-07', '2026-12-13'])
    }
    const before = await Note.find({ userId: user.userId }).lean()
    const calendar = await listRevisions(user.user.id, { from: '2026-12-01', to: '2026-12-31' }, now)
    expect(calendar.subjectScores).toEqual({ SPM: 66, Biology: 66 })
    expect(calendar.events.filter(e => e.state === 'scheduled')).toHaveLength(8)
    expect(calendar.events.some(e => e.subject === 'Biology' && e.state === 'tentative')).toBe(true)
    expect(await Note.find({ userId: user.userId }).lean()).toEqual(before)
    expect(await PracticeSession.countDocuments()).toBe(0)
    const filtered = await listRevisions(user.user.id, { subject: 'Biology' }, now)
    expect(filtered.events.every(e => e.subject === 'Biology')).toBe(true)
  })

  it('suppresses missed repeats and anchors early/late completions to their actual day', async () => {
    const user = await owner()
    const note = await topic(user.userId, 'Physics')
    await completeRevision(user.userId.toString(), note.id, sessionId(), [answer(82)], now)
    const missed = await listRevisions(user.user.id, {}, new Date('2026-12-09T06:00:00Z'))
    expect(missed.backlog).toHaveLength(1)
    expect(missed.backlog[0]!.date).toBe('2026-12-08')
    expect(missed.events.filter(e => e.state === 'tentative')).toHaveLength(0)
    const late = await completeRevision(user.userId.toString(), note.id, sessionId(), [answer(55)], new Date('2026-12-09T06:00:00Z'))
    expect(late.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-12-11')
    const early = await completeRevision(user.userId.toString(), note.id, sessionId(), [answer(32)], new Date('2026-12-10T06:00:00Z'))
    expect(early.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-12-11')
  })

  it('retains legacy dates until adoption, excludes untested defaults and includes real zeroes', async () => {
    const user = await owner()
    const legacy = await topic(user.userId, 'Math', 'Legacy')
    await Note.updateOne({ _id: legacy._id }, { $set: { practiceCount: 2, retentionHealth: 95, baseIntervalDays: 1, interval: 1, reviewCompletedAt: now, nextReviewDate: dayDate('2026-12-20') } })
    const untested = await topic(user.userId, 'Math', 'Untested')
    const zero = await topic(user.userId, 'Math', 'Zero')
    await completeRevision(user.userId.toString(), zero.id, sessionId(), [answer(0)], now)
    expect((await Note.findById(legacy._id))!.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-12-20')
    const calendar = await listRevisions(user.user.id, {}, now)
    expect(calendar.subjectScores.Math).toBe(48)
    expect(calendar.events.filter(e => e.noteId === toPublicNoteId(untested._id))).toHaveLength(1)
    expect(calendar.events.find(e => e.noteId === toPublicNoteId(untested._id))!.retentionScore).toBeNull()
    const adopted = await completeRevision(user.userId.toString(), legacy.id, sessionId(), [answer(95)], now)
    expect(adopted.baseIntervalDays).toBe(14)
    expect(adopted.schedulingPolicyVersion).toBe(2)
  })

  it('converges after concurrent subject completions and does not count retries twice', async () => {
    const user = await owner()
    const a = await topic(user.userId, 'Chemistry', 'A')
    const b = await topic(user.userId, 'Chemistry', 'B')
    const firstId = sessionId()
    await Promise.all([
      completeRevision(user.userId.toString(), a.id, firstId, [answer(32)], now),
      completeRevision(user.userId.toString(), b.id, sessionId(), [answer(94)], now),
    ])
    expect((await Note.findById(a.id))!.interval).toBe(1)
    expect((await Note.findById(b.id))!.interval).toBe(12)
    await completeRevision(user.userId.toString(), a.id, firstId, [answer(32)], now)
    expect((await Note.findById(a.id))!.practiceCount).toBe(1)
  })

  it('lists more than 50 topics, protects ownership and rejects invalid dates/timezones', async () => {
    const user = await owner()
    const tomorrow = addDays(calendarDay(new Date(), 'Asia/Kolkata'), 1)
    await Note.insertMany(Array.from({ length: 65 }, (_, i) => ({ userId: user.userId, subject: i % 2 ? 'Physics' : 'History', title: `Topic ${i}`, content: 'Text', nextReviewDate: dayDate(tomorrow) })))
    const response = await app.inject({ method: 'GET', url: '/api/v1/calendar/revisions', headers: user.headers })
    expect(response.statusCode).toBe(200)
    expect(response.json().events).toHaveLength(65)
    const other = await owner()
    const privateResponse = await app.inject({ method: 'GET', url: '/api/v1/calendar/revisions', headers: other.headers })
    expect(privateResponse.json().events).toHaveLength(0)
    for (const query of ['from=2026-02-30', 'from=2026-12-10&to=2026-12-01', 'from=2026-01-01&to=2028-01-01']) {
      expect((await app.inject({ method: 'GET', url: `/api/v1/calendar/revisions?${query}`, headers: user.headers })).statusCode).toBe(400)
    }
    expect((await app.inject({ method: 'POST', url: '/api/v1/calendar/settings', headers: user.headers, payload: { studyMode: 'skill', timeZone: 'Invalid/City' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/v1/calendar/revisions' })).statusCode).toBe(401)
  })

  it('updates subject deadlines immediately and keeps unrelated subjects unchanged', async () => {
    const user = await owner()
    const today = calendarDay(new Date(), 'Asia/Kolkata')
    const a = await topic(user.userId, 'Math')
    const b = await topic(user.userId, 'Literature')
    await completeRevision(user.userId.toString(), a.id, sessionId(), [answer(94)])
    await completeRevision(user.userId.toString(), b.id, sessionId(), [answer(94)])
    const created = await app.inject({ method: 'POST', url: '/api/v1/calendar/important-dates', headers: user.headers, payload: { title: 'Math test', subject: 'Math', date: addDays(today, 6), priority: 'high' } })
    expect(created.statusCode).toBe(201)
    expect((await Note.findById(a.id))!.interval).toBe(3)
    expect((await Note.findById(b.id))!.interval).toBe(14)
    await app.inject({ method: 'DELETE', url: `/api/v1/calendar/important-dates/${created.json().id}`, headers: user.headers })
    expect((await Note.findById(a.id))!.interval).toBe(14)
  })

  it('preserves real completed history across a subject move and topic deletion', async () => {
    const user = await owner()
    const note = await topic(user.userId, 'History', 'Original title')
    const session = await PracticeSession.create({ userId: user.userId, noteId: note._id, active: false, completedAt: now, questions: [{ id: 'q' }], responses: { q: answer(82) } })
    const moved = await app.inject({ method: 'PATCH', url: `/api/v1/notes/${toPublicNoteId(note._id)}`, headers: user.headers, payload: { subject: 'Politics', title: 'New title' } })
    expect(moved.statusCode).toBe(200)
    const deleted = await app.inject({ method: 'DELETE', url: `/api/v1/notes/${toPublicNoteId(note._id)}`, headers: user.headers })
    expect(deleted.statusCode).toBe(200)
    expect(await PracticeSession.exists({ _id: session._id })).toBeTruthy()
    const calendar = await listRevisions(user.user.id, { from: '2026-12-01', to: '2026-12-31' }, now)
    expect(calendar.events).toHaveLength(1)
    expect(calendar.events[0]).toMatchObject({ title: 'Original title', subject: 'History', state: 'completed', retentionScore: 82, canPractice: false })
  })

  it('preserves overdue dates and clamps a newly advanced sibling to today', async () => {
    const user = await owner()
    const note = await topic(user.userId, 'Math')
    await Note.updateOne({ _id: note._id }, { $set: { schedulingPolicyVersion: 2, practiceCount: 1, retentionHealth: 32, baseIntervalDays: 14, reviewCompletedAt: new Date('2026-11-20T06:00:00Z'), nextReviewDate: dayDate('2026-12-10') } })
    await rescheduleSubjects(user.userId.toString(), ['Math'], now)
    expect((await Note.findById(note.id))!.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-12-01')
    await Note.updateOne({ _id: note._id }, { $set: { nextReviewDate: dayDate('2026-11-25') } })
    await rescheduleSubjects(user.userId.toString(), ['Math'], now)
    expect((await Note.findById(note.id))!.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-11-25')
  })

  it('uses the local day when a quiz finishes after midnight in India', async () => {
    const user = await owner()
    const note = await topic(user.userId, 'Languages')
    const result = await completeRevision(user.userId.toString(), note.id, sessionId(), [answer(32)], new Date('2026-11-30T19:00:00Z'))
    expect(result.nextReviewDate!.toISOString().slice(0, 10)).toBe('2026-12-02')
    await ImportantDate.create({ userId: user.userId, subject: 'Languages', title: 'Expired', priority: 'high', date: dayDate('2026-11-30') })
    await rescheduleSubjects(user.userId.toString(), ['Languages'], now)
    expect((await Note.findById(note.id))!.interval).toBe(1)
  })
  it('allows timezone detection with an expired stored exam and reschedules future dates on timezone change', async () => {
    const user = await owner()
    await User.updateOne({ _id: user.userId }, { $set: { calendarSettings: { studyMode: 'exam', examTargetDate: dayDate('2020-01-01') } } })
    const detected = await app.inject({ method: 'POST', url: '/api/v1/calendar/settings', headers: user.headers, payload: { timeZone: 'Asia/Kolkata' } })
    expect(detected.statusCode).toBe(200)
    expect(detected.json()).toMatchObject({ timeZone: 'Asia/Kolkata', timeZoneConfigured: true, examTargetDate: '2020-01-01' })
    const note = await topic(user.userId, 'Geography')
    const today = calendarDay(new Date(), 'UTC')
    await Note.updateOne({ _id: note._id }, { $set: { practiceCount: 1, retentionHealth: 94, baseIntervalDays: 14, schedulingPolicyVersion: 2, reviewCompletedAt: new Date(`${today}T19:00:00Z`), nextReviewDate: dayDate(addDays(today, 20)) } })
    await app.inject({ method: 'POST', url: '/api/v1/calendar/settings', headers: user.headers, payload: { studyMode: 'skill', timeZone: 'UTC' } })
    expect((await Note.findById(note.id))!.nextReviewDate!.toISOString().slice(0, 10)).toBe(addDays(today, 14))
    await app.inject({ method: 'POST', url: '/api/v1/calendar/settings', headers: user.headers, payload: { timeZone: 'Asia/Kolkata' } })
    expect((await Note.findById(note.id))!.nextReviewDate!.toISOString().slice(0, 10)).toBe(addDays(today, 15))
  })

  it('moves deadline effects between subjects when a test is edited', async () => {
    const user = await owner()
    const today = calendarDay(new Date(), 'Asia/Kolkata')
    const a = await topic(user.userId, 'Math')
    const b = await topic(user.userId, 'Literature')
    await completeRevision(user.userId.toString(), a.id, sessionId(), [answer(94)])
    await completeRevision(user.userId.toString(), b.id, sessionId(), [answer(94)])
    const created = await app.inject({ method: 'POST', url: '/api/v1/calendar/important-dates', headers: user.headers, payload: { title: 'Quiz', subject: 'Math', date: addDays(today, 6), priority: 'high' } })
    await app.inject({ method: 'PATCH', url: `/api/v1/calendar/important-dates/${created.json().id}`, headers: user.headers, payload: { subject: 'Literature' } })
    expect((await Note.findById(a.id))!.interval).toBe(14)
    expect((await Note.findById(b.id))!.interval).toBe(3)
  })

})
