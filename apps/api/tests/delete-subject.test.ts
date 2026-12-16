import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { Subject } from '../src/models/Subject.js'
import { Note } from '../src/models/Note.js'
import { StudyMaterial } from '../src/models/StudyMaterial.js'
import { Evaluation } from '../src/models/Evaluation.js'
import { PracticeSession } from '../src/models/PracticeSession.js'
import { PipelineRun } from '../src/models/PipelineRun.js'
import { ImportantDate } from '../src/models/ImportantDate.js'
import { RetentionSnapshot } from '../src/models/RetentionSnapshot.js'
import { RetentionMemoryEvent } from '../src/models/RetentionMemoryEvent.js'
import { getRetentionHistory, initializeAnalytics } from '../src/modules/analytics/retention-history.service.js'
import { getTodayEvaluationCount } from '../src/modules/billing/usage-policy.service.js'
import * as storage from '../src/shared/storage/audio-storage.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'
import { multipart } from './helpers/multipart.js'

describe('Delete a subject and its contents', () => {
  let app: FastifyInstance
  let directory: string
  const previousDirectory = env.AUDIO_DIR
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'mindecho-subject-delete-'))
    env.AUDIO_DIR = directory
    storage.resetAudioStorage()
    app = await buildApp()
  })
  afterAll(async () => {
    await app.close()
    env.AUDIO_DIR = previousDirectory
    storage.resetAudioStorage()
    await rm(directory, { recursive: true, force: true })
  })

  it('removes owned data and files while preserving past charts, usage, and other users/subjects', async () => {
    const owner = await registerTestUser(app)
    const other = await registerTestUser(app, { email: 'other-subject-delete@test.com' })
    const headers = { authorization: `Bearer ${owner.token}` }
    const name = 'Physics / optics & lab'
    const path = `/api/v1/subjects/${encodeURIComponent(name)}`
    const topic = await createTestNote(app, owner, { subject: name })
    const kept = await createTestNote(app, owner, { subject: 'Biology' })
    const others = await createTestNote(app, other, { subject: name })
    const userId = fromPublicUserId(owner.user.id)
    const noteId = fromPublicNoteId(topic.id)
    await ImportantDate.create({ userId, subject: name, title: 'Exam', date: new Date('2027-01-01') })
    await ImportantDate.create({ userId, subject: 'Biology', title: 'Keep exam', date: new Date('2027-01-01') })
    const prepared = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    const { sessionId, questions } = prepared.json()
    for (const question of questions) {
      const evaluated = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers,
        payload: { noteId: topic.id, sessionId, questionId: question.id, explanationText: 'A binary search tree has smaller keys on the left and larger keys on the right.' } })
      expect(evaluated.statusCode).toBe(200)
    }
    // Both completed history and an active practice session must be removed.
    await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    const evaluation = await Evaluation.findOne({ userId, noteId }).orFail()
    evaluation.audioUrl = await storage.saveAudioFile(owner.user.id, evaluation.id, Buffer.from('legacy recording'))
    await evaluation.save()
    await PipelineRun.create({ userId, kind: 'note_index', refId: topic.id, status: 'succeeded' })
    const keys = [evaluation.audioUrl]
    for (const url of [`${path}/resources`, `/api/v1/notes/${topic.id}/materials`]) {
      const upload = multipart([{ name: 'file', filename: 'optics.txt', type: 'text/plain', value: Buffer.from('Light reflects and refracts across surfaces and lenses.') }])
      const response = await app.inject({ method: 'POST', url, headers: { ...headers, 'content-type': upload.contentType }, payload: upload.body })
      expect(response.statusCode).toBe(201)
      const material = await StudyMaterial.findById(response.json().id.replace('resource_', '')).orFail()
      keys.push(material.storageKey!)
    }
    await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/materials/text`, headers, payload: { title: 'Pasted notes', content: 'Light travels through lenses and is refracted.' } })
    const historyBefore = await RetentionSnapshot.find({ userId }).sort({ at: 1, _id: 1 }).lean()
    const memoryBefore = await RetentionMemoryEvent.countDocuments({ userId, noteId })

    const deleted = await app.inject({ method: 'DELETE', url: path, headers })
    expect(deleted.statusCode).toBe(200)
    expect(deleted.json()).toEqual({ success: true, deletedSubject: name, deletedTopicCount: 1, deletedResourceCount: 3 })
    expect(await Note.findById(noteId)).toBeNull()
    expect(await Subject.exists({ userId, name })).toBeNull()
    expect(await StudyMaterial.countDocuments({ userId, subject: name })).toBe(0)
    expect(await Evaluation.countDocuments({ userId, noteId })).toBe(0)
    expect(await PracticeSession.countDocuments({ userId, noteId })).toBe(0)
    expect(await PipelineRun.countDocuments({ userId })).toBe(0)
    expect(await ImportantDate.countDocuments({ userId, subject: name })).toBe(0)
    for (const key of keys) await expect(storage.readAudioFile(key)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await Note.findById(fromPublicNoteId(kept.id))).toBeTruthy()
    expect(await Note.findById(fromPublicNoteId(others.id))).toBeTruthy()
    expect(await ImportantDate.countDocuments({ userId, subject: 'Biology' })).toBe(1)
    expect(await getTodayEvaluationCount(owner.user.id)).toBe(3)
    expect(await RetentionSnapshot.find({ _id: { $in: historyBefore.map(row => row._id) } }).sort({ at: 1, _id: 1 }).lean()).toEqual(historyBefore)
    expect(await RetentionMemoryEvent.countDocuments({ userId, noteId })).toBe(memoryBefore + 1)
    expect(await RetentionMemoryEvent.exists({ userId, noteId, kind: 'delete' })).toBeTruthy()
    const history = await getRetentionHistory(userId.toString(), 'all')
    expect(history.current.subjects.map(subject => subject.name)).not.toContain(name)
    expect(history.current.total).toBe(1)
    expect(history.forecastPoints.every(point => point.score === null)).toBe(true)
    await initializeAnalytics()
    const restarted = await buildApp()
    try {
      const list = await restarted.inject({ method: 'GET', url: '/api/v1/subjects', headers })
      expect(list.json().map((item: { name: string }) => item.name)).toEqual(['Biology'])
      expect((await restarted.inject({ method: 'GET', url: `${path}/topics`, headers })).statusCode).toBe(404)
    } finally { await restarted.close() }
  })

  it.each(['empty', 'topics-only', 'resources-only'])('deletes a %s subject without requiring a registry entry', async kind => {
    const owner = await registerTestUser(app)
    const headers = { authorization: `Bearer ${owner.token}` }
    const userId = fromPublicUserId(owner.user.id)
    if (kind === 'topics-only') await createTestNote(app, owner, { subject: 'Delete me' })
    else await Subject.create({ userId, name: 'Delete me' })
    if (kind === 'resources-only') {
      const upload = multipart([{ name: 'file', filename: 'notes.txt', type: 'text/plain', value: Buffer.from('Notes for a subject with resources but no topics.') }])
      expect((await app.inject({ method: 'POST', url: '/api/v1/subjects/Delete%20me/resources', headers: { ...headers, 'content-type': upload.contentType }, payload: upload.body })).statusCode).toBe(201)
    }
    if (kind !== 'empty') await Subject.deleteMany({ userId })
    const response = await app.inject({ method: 'DELETE', url: '/api/v1/subjects/%20Delete%20me%20', headers })
    expect(response.statusCode).toBe(200)
    expect((await app.inject({ method: 'GET', url: '/api/v1/subjects', headers })).json()).toEqual([])
  })

  it('requires authentication and returns 404 for absent or another user’s subject', async () => {
    const owner = await registerTestUser(app)
    const other = await registerTestUser(app, { email: 'hidden-delete@test.com' })
    await createTestNote(app, other, { subject: 'Private' })
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/subjects/Private' })).statusCode).toBe(401)
    for (const name of ['Private', 'Missing']) {
      const response = await app.inject({ method: 'DELETE', url: `/api/v1/subjects/${name}`, headers: { authorization: `Bearer ${owner.token}` } })
      expect(response.statusCode).toBe(404)
      expect(response.json().error.code).toBe('SUBJECT_NOT_FOUND')
    }
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/subjects/%20', headers: { authorization: `Bearer ${owner.token}` } })).statusCode).toBe(400)
  })

  it.each(['x'.repeat(120), '物'.repeat(120)])('deletes names at the allowed length, including URL-encoded Unicode: %s', async name => {
    const owner = await registerTestUser(app)
    const headers = { authorization: `Bearer ${owner.token}` }
    expect((await app.inject({ method: 'POST', url: '/api/v1/subjects', headers, payload: { name } })).statusCode).toBe(201)
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/subjects/${encodeURIComponent(name)}`, headers })).statusCode).toBe(200)
  })

  it('cleans archived practice results without deleting topics moved to another subject', async () => {
    const owner = await registerTestUser(app)
    const userId = fromPublicUserId(owner.user.id)
    const headers = { authorization: `Bearer ${owner.token}` }
    const archived = await createTestNote(app, owner, { subject: 'Archive' })
    const moved = await createTestNote(app, owner, { subject: 'Archive' })
    for (const topic of [archived, moved]) {
      expect((await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload: { noteId: topic.id, explanationText: 'A binary search tree orders smaller keys on the left and larger keys on the right.' } })).statusCode).toBe(200)
    }
    expect((await app.inject({ method: 'DELETE', url: `/api/v1/notes/${archived.id}`, headers })).statusCode).toBe(200)
    expect((await app.inject({ method: 'PATCH', url: `/api/v1/notes/${moved.id}`, headers, payload: { subject: 'Biology' } })).statusCode).toBe(200)
    const response = await app.inject({ method: 'DELETE', url: '/api/v1/subjects/Archive', headers })
    expect(response.statusCode).toBe(200)
    expect(await Evaluation.countDocuments({ userId, noteId: fromPublicNoteId(archived.id) })).toBe(0)
    expect(await Evaluation.countDocuments({ userId, noteId: fromPublicNoteId(moved.id) })).toBe(1)
    expect((await Note.findById(fromPublicNoteId(moved.id)))?.subject).toBe('Biology')
    expect(await RetentionMemoryEvent.countDocuments({ userId, noteId: fromPublicNoteId(archived.id) })).toBeGreaterThan(0)
  })

  it('retains file references on storage failure and retries after partial file removal', async () => {
    const owner = await registerTestUser(app)
    const headers = { authorization: `Bearer ${owner.token}` }
    const topic = await createTestNote(app, owner, { subject: 'Retry' })
    for (const filename of ['first.txt', 'second.txt']) {
      const upload = multipart([{ name: 'file', filename, type: 'text/plain', value: Buffer.from(`Unique study notes for ${filename}.`) }])
      await app.inject({ method: 'POST', url: '/api/v1/subjects/Retry/resources', headers: { ...headers, 'content-type': upload.contentType }, payload: upload.body })
    }
    const original = storage.deleteAudioFile
    const spy = vi.spyOn(storage, 'deleteAudioFile').mockImplementationOnce(original).mockRejectedValueOnce(new Error('Storage unavailable'))
    const failed = await app.inject({ method: 'DELETE', url: '/api/v1/subjects/Retry', headers })
    expect(failed.statusCode).toBe(503)
    expect(failed.json().error.code).toBe('SUBJECT_DELETE_INCOMPLETE')
    expect(await Note.findById(fromPublicNoteId(topic.id))).toBeTruthy()
    expect(await StudyMaterial.countDocuments({ subject: 'Retry' })).toBe(2)
    spy.mockRestore()
    const retried = await app.inject({ method: 'DELETE', url: '/api/v1/subjects/Retry', headers })
    expect(retried.statusCode).toBe(200)
    expect(retried.json().deletedResourceCount).toBe(2)
    expect((await app.inject({ method: 'GET', url: '/api/v1/subjects', headers })).json()).toEqual([])
  })
})
