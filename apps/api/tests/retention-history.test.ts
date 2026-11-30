import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'
import { Note } from '../src/models/Note.js'
import { RetentionSnapshot } from '../src/models/RetentionSnapshot.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { ensureRetentionBaseline, recordRetention, getRetentionHistory, initializeAnalytics } from '../src/modules/analytics/retention-history.service.js'

describe('Subject creation and retention history', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })
  it('persists empty subjects, validates names and permits resources before topics', async () => {
    const user = await registerTestUser(app)
    const headers = { authorization: `Bearer ${user.token}` }
    const created = await app.inject({ method: 'POST', url: '/api/v1/subjects', headers, payload: { name: '  Physics  ' } })
    expect(created.statusCode).toBe(201)
    expect(created.json()).toMatchObject({ name: 'Physics', topicCount: 0, retentionScore: null })
    expect((await app.inject({ method: 'POST', url: '/api/v1/subjects', headers, payload: { name: 'Physics' } })).statusCode).toBe(409)
    expect((await app.inject({ method: 'POST', url: '/api/v1/subjects', headers, payload: { name: ' ' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/v1/subjects/Physics/topics', headers })).json()).toEqual([])
    expect((await app.inject({ method: 'GET', url: '/api/v1/subjects/Physics/resources', headers })).statusCode).toBe(200)
    const boundary = 'subject-upload'
    const payload = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="notes.txt"\r\nContent-Type: text/plain\r\n\r\nForce is mass times acceleration.\r\n--${boundary}--\r\n`)
    expect((await app.inject({ method: 'POST', url: '/api/v1/subjects/Physics/resources', headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload })).statusCode).toBe(201)
    const other = await registerTestUser(app, { email: 'history-other@test.com' })
    expect((await app.inject({ method: 'GET', url: '/api/v1/subjects', headers: { authorization: `Bearer ${other.token}` } })).json()).toEqual([])
    const again = await app.inject({ method: 'GET', url: '/api/v1/subjects', headers })
    expect(again.json()[0]).toMatchObject({ name: 'Physics', topicCount: 0, resourceCount: 1 })
  })
  it('weights tested topics equally and records one baseline and event per key', async () => {
    const user = await registerTestUser(app)
    const uid = fromPublicUserId(user.user.id).toString()
    const one = await createTestNote(app, user)
    const note = await Note.findById(fromPublicNoteId(one.id)).orFail()
    await Note.updateOne({ _id: note._id }, { $set: { practiceCount: 1, retentionHealth: 100, subject: 'A' } })
    await Note.create({ userId: uid, title: 'Other', subject: 'A', content: 'text', practiceCount: 1, retentionHealth: 100 })
    await Note.create({ userId: uid, title: 'Zero', subject: 'B', content: 'text', practiceCount: 1, retentionHealth: 0 })
    await Note.create({ userId: uid, title: 'Untested', subject: 'B', content: 'text' })
    await initializeAnalytics(); await initializeAnalytics(); await ensureRetentionBaseline(uid)
    await recordRetention(uid, 'Completed test', 'test-one', new Date('2030-01-01T10:00:00Z'))
    await recordRetention(uid, 'Completed test', 'test-one', new Date('2030-01-01T11:00:00Z'))
    expect(await RetentionSnapshot.countDocuments({ userId: uid, eventKey: 'baseline' })).toBe(1)
    expect(await RetentionSnapshot.countDocuments({ userId: uid, eventKey: 'test-one' })).toBe(1)
    const history = await getRetentionHistory(uid, '7', undefined, new Date('2030-01-04T00:00:00Z'))
    expect(history.current.overall).toBe(67)
    expect(history.current.rated).toBe(3)
    expect(history.subjects.find(s => s.name === 'B')?.score).toBe(0)
    expect(history.completedTests).toBe(1)
    const selected = await getRetentionHistory(uid, '7', 'B', new Date('2030-01-04T00:00:00Z'))
    expect(selected.points.at(-1)?.score).toBe(0)
    await Note.deleteMany({ userId: uid })
    expect((await getRetentionHistory(uid, '7', 'B', new Date('2030-01-04T00:00:00Z'))).points.at(-1)?.score).toBe(0)
  })
  it('rejects bad ranges and scopes analytics to the signed-in account', async () => {
    const user = await registerTestUser(app)
    const headers = { authorization: `Bearer ${user.token}` }
    expect((await app.inject({ method: 'GET', url: '/api/v1/analytics/retention?range=invalid', headers })).statusCode).toBe(400)
    const response = await app.inject({ method: 'GET', url: '/api/v1/analytics/retention?range=30', headers })
    expect(response.statusCode).toBe(200)
    expect(response.json().current.overall).toBeNull()
    expect(response.json().change).toBeNull()
  })
})
