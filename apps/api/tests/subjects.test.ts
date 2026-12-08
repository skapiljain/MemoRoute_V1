import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { StudyMaterial } from '../src/models/StudyMaterial.js'
import { buildApp } from '../src/app.js'
import { deleteAudioFile } from '../src/shared/storage/audio-storage.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'
import { multipart } from './helpers/multipart.js'

describe('Subject and resource APIs', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    await app.close()
  })

  it('lists owned subjects and topics, persists subject files across login, and isolates resources', async () => {
    const owner = await registerTestUser(app, { email: 'subject-owner@test.com' })
    const other = await registerTestUser(app, { email: 'subject-other@test.com' })
    const topic = await createTestNote(app, owner, { title: 'Cell Structure', subject: 'Biology' })

    const subjects = await app.inject({
      method: 'GET',
      url: '/api/v1/subjects',
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(subjects.statusCode).toBe(200)
    expect(subjects.json()).toContainEqual({ retentionEstimate: { score: null, asOf: expect.any(String), modelVersion: 'half-life-v1' }, name: 'Biology', topicCount: 1, resourceCount: 0, retentionScore: null, ratedTopicCount: 0, dueTodayCount: 0 })

    const topics = await app.inject({
      method: 'GET',
      url: '/api/v1/subjects/Biology/topics',
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(topics.statusCode).toBe(200)
    expect(topics.json().map((item: { title: string }) => item.title)).toContain('Cell Structure')
    expect(topics.json().map((item: { id: string }) => item.id)).toContain(topic.id)

    const content = Buffer.from('Mitochondria produce energy for the cell through cellular respiration.')
    const upload = multipart([
      { name: 'file', value: content, filename: 'cell-notes.txt', type: 'text/plain' },
    ])
    const uploaded = await app.inject({
      method: 'POST',
      url: '/api/v1/subjects/Biology/resources',
      headers: {
        authorization: `Bearer ${owner.token}`,
        'content-type': upload.contentType,
      },
      payload: upload.body,
    })
    expect(uploaded.statusCode).toBe(201)
    expect(uploaded.json()).toMatchObject({ originalName: 'cell-notes.txt', fileSizeBytes: content.length })
    const resourceId = uploaded.json().id as string

    const stored = await StudyMaterial.findOne({ _id: resourceId.replace('resource_', '') })
    expect(stored?.storageKey).toBeTruthy()

    const topicContent = Buffer.from('The cell membrane regulates what enters and leaves a cell.')
    const topicUpload = multipart([
      { name: 'file', value: topicContent, filename: 'membrane.txt', type: 'text/plain' },
    ])
    const attachedToTopic = await app.inject({
      method: 'POST',
      url: `/api/v1/notes/${topic.id}/materials`,
      headers: {
        authorization: `Bearer ${owner.token}`,
        'content-type': topicUpload.contentType,
      },
      payload: topicUpload.body,
    })
    expect(attachedToTopic.statusCode).toBe(201)
    const topicResourceId = attachedToTopic.json().id as string
    const topicResource = await StudyMaterial.findById(topicResourceId.replace('resource_', ''))
    expect(topicResource?.storageKey).toBeTruthy()
    expect(topicResource?.subject).toBe('Biology')
    expect(topicResource?.noteId?.toString()).toBe(topic.id.replace('note_', ''))

    const pastedText = 'Membranes contain proteins that move selected molecules across the cell boundary.'
    const textMaterial = await app.inject({
      method: 'POST',
      url: `/api/v1/notes/${topic.id}/materials/text`,
      headers: { authorization: `Bearer ${owner.token}` },
      payload: { title: 'Pasted membrane notes', content: pastedText },
    })
    expect(textMaterial.statusCode).toBe(201)
    const textResourceId = textMaterial.json().id as string

    const listing = await app.inject({
      method: 'GET',
      url: '/api/v1/subjects/Biology/resources',
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(listing.statusCode).toBe(200)
    expect(listing.json()).toHaveLength(3)
    expect(listing.json().find((item: { id: string }) => item.id === resourceId).preview).toContain('Mitochondria')
    expect(listing.json().find((item: { id: string }) => item.id === textResourceId).hasOriginalFile).toBe(false)

    const file = await app.inject({
      method: 'GET',
      url: `/api/v1/subjects/Biology/resources/${resourceId}/file?disposition=attachment`,
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('text/plain')
    expect(file.rawPayload.equals(content)).toBe(true)

    const topicFile = await app.inject({
      method: 'GET',
      url: `/api/v1/subjects/Biology/resources/${topicResourceId}/file?disposition=attachment`,
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(topicFile.statusCode).toBe(200)
    expect(topicFile.rawPayload.equals(topicContent)).toBe(true)

    const extractedTextFile = await app.inject({
      method: 'GET',
      url: `/api/v1/subjects/Biology/resources/${textResourceId}/file?disposition=attachment`,
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(extractedTextFile.statusCode).toBe(200)
    expect(extractedTextFile.headers['content-disposition']).toContain('Pasted%20membrane%20notes.txt')
    expect(extractedTextFile.rawPayload.toString('utf8')).toBe(pastedText)

    const hiddenSubjects = await app.inject({
      method: 'GET',
      url: '/api/v1/subjects',
      headers: { authorization: `Bearer ${other.token}` },
    })
    expect(hiddenSubjects.json()).toEqual([])
    const hiddenFile = await app.inject({
      method: 'GET',
      url: `/api/v1/subjects/Biology/resources/${resourceId}/file`,
      headers: { authorization: `Bearer ${other.token}` },
    })
    expect(hiddenFile.statusCode).toBe(404)

    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      payload: { refreshToken: owner.refreshToken },
    })
    const relogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: owner.user.email, password: 'SecurePassword123!' },
    })
    expect(relogin.statusCode).toBe(200)
    const persistentList = await app.inject({
      method: 'GET',
      url: '/api/v1/subjects/Biology/resources',
      headers: { authorization: `Bearer ${relogin.json().token}` },
    })
    expect(persistentList.json().map((item: { id: string }) => item.id)).toEqual(expect.arrayContaining([resourceId, topicResourceId, textResourceId]))

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/v1/subjects/Biology/resources/${resourceId}`,
      headers: { authorization: `Bearer ${relogin.json().token}` },
    })
    expect(removed.statusCode).toBe(200)
    expect(removed.json()).toEqual({ success: true, deletedId: resourceId })
    expect(await StudyMaterial.findById(resourceId.replace('resource_', ''))).toBeNull()
    if (stored?.storageKey) await deleteAudioFile(stored.storageKey)

    const removeTopicResource = await app.inject({
      method: 'DELETE',
      url: `/api/v1/notes/${topic.id}/materials/${topicResourceId}`,
      headers: { authorization: `Bearer ${relogin.json().token}` },
    })
    expect(removeTopicResource.statusCode).toBe(200)
    if (topicResource?.storageKey) await deleteAudioFile(topicResource.storageKey)

    const removeTextResource = await app.inject({
      method: 'DELETE',
      url: `/api/v1/subjects/Biology/resources/${textResourceId}`,
      headers: { authorization: `Bearer ${relogin.json().token}` },
    })
    expect(removeTextResource.statusCode).toBe(200)
  })
})
