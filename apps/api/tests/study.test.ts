import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { registerTestUser } from './helpers/auth.js'
import { multipart } from './helpers/multipart.js'

describe('Study materials and quizzes API', () => {
  let app: FastifyInstance

  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })

  it('uploads text, generates grounded questions, scores and stores an attempt', async () => {
    const session = await registerTestUser(app)
    const materialText = 'Photosynthesis converts light energy into chemical energy. Chlorophyll absorbs light in the chloroplast.'
    const form = multipart([
      { name: 'title', value: 'Photosynthesis' },
      { name: 'subject', value: 'Biology' },
      { name: 'text', value: materialText },
    ])
    const upload = await app.inject({ method: 'POST', url: '/api/v1/study/materials', headers: { authorization: `Bearer ${session.token}`, 'content-type': form.contentType }, payload: form.body })
    expect(upload.statusCode).toBe(201)
    const note = upload.json() as { id: string; content: string }
    expect(note.content).toContain('chloroplast')

    const generated = await app.inject({ method: 'POST', url: `/api/v1/study/${note.id}/questions`, headers: { authorization: `Bearer ${session.token}` }, payload: { count: 2, type: 'short_answer', difficulty: 'easy' } })
    expect(generated.statusCode).toBe(200)
    const questions = generated.json() as Array<{ id: string; answer?: string }>
    expect(questions).toHaveLength(2)
    expect(questions[0]?.answer).toBeUndefined()

    const answered = await app.inject({ method: 'POST', url: `/api/v1/study/${note.id}/answer`, headers: { authorization: `Bearer ${session.token}` }, payload: { questionId: questions[0]!.id, answer: materialText, mode: 'text', responseTimeMs: 12_000 } })
    expect(answered.statusCode).toBe(200)
    expect(answered.json().nextReviewDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const attempts = await app.inject({ method: 'GET', url: `/api/v1/study/${note.id}/attempts`, headers: { authorization: `Bearer ${session.token}` } })
    expect(attempts.statusCode).toBe(200)
    expect(attempts.json()).toHaveLength(1)
    expect(attempts.json()[0].retentionScore).toBeTypeOf('number')
  })

  it('limits topic data to its owner', async () => {
    const owner = await registerTestUser(app)
    const other = await registerTestUser(app)
    const form = multipart([{ name: 'title', value: 'Private topic' }, { name: 'subject', value: 'Biology' }, { name: 'text', value: 'A sufficiently long private block of study material for this test.' }])
    const upload = await app.inject({ method: 'POST', url: '/api/v1/study/materials', headers: { authorization: `Bearer ${owner.token}`, 'content-type': form.contentType }, payload: form.body })
    const note = upload.json() as { id: string }
    const response = await app.inject({ method: 'POST', url: `/api/v1/study/${note.id}/questions`, headers: { authorization: `Bearer ${other.token}` }, payload: { count: 1, type: 'short_answer', difficulty: 'easy' } })
    expect(response.statusCode).toBe(404)
  })
})
