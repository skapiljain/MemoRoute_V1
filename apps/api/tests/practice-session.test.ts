import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { env } from '../src/config/env.js'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import { Evaluation } from '../src/models/Evaluation.js'
import * as ports from '../src/shared/ports/index.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

describe('Multi-question practice', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })

  it('creates three questions, expands old topics to eight unique questions, and preserves scores', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    const note = await Note.findById(fromPublicNoteId(topic.id))
    expect(note!.practiceQuestions).toHaveLength(3)
    const first = note!.practiceQuestions[0]!
    await Note.updateOne({ _id: note!._id }, { $set: { practiceQuestions: [{ ...first.toObject(), score: 7 }] } })
    const headers = { authorization: `Bearer ${owner.token}` }
    const response = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 8 } })
    expect(response.statusCode).toBe(200)
    const questions = response.json().questions
    expect(questions).toHaveLength(8)
    expect(new Set(questions.map((q: { question: string }) => q.question.toLowerCase())).size).toBe(8)
    expect(questions[0]).toMatchObject({ id: first.id, score: 7 })
    const again = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    expect(again.json().questions).toHaveLength(8)
    expect(again.json().sessionId).toBe(response.json().sessionId)
    expect((await Note.findById(note!._id))!.practiceQuestions).toHaveLength(8)
    for (const count of [1, 2, 9]) {
      const invalid = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count } })
      expect(invalid.statusCode).toBe(400)
    }
    const other = await registerTestUser(app, { email: 'other-practice@test.com' })
    const forbidden = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers: { authorization: `Bearer ${other.token}` }, payload: { count: 3 } })
    expect(forbidden.statusCode).toBe(404)
  })

  it('saves topics with three questions when optional embeddings have no OpenAI key', async () => {
    const oldEnabled = env.EMBEDDING_ENABLED
    const oldKey = env.OPENAI_API_KEY
    const oldProcessKey = process.env.OPENAI_API_KEY
    try {
      env.EMBEDDING_ENABLED = true
      env.OPENAI_API_KEY = undefined
      delete process.env.OPENAI_API_KEY
      const owner = await registerTestUser(app)
      const topic = await createTestNote(app, owner)
      expect((await Note.findById(fromPublicNoteId(topic.id)))!.practiceQuestions).toHaveLength(3)
    } finally {
      env.EMBEDDING_ENABLED = oldEnabled
      env.OPENAI_API_KEY = oldKey
      if (oldProcessKey === undefined) delete process.env.OPENAI_API_KEY
      else process.env.OPENAI_API_KEY = oldProcessKey
    }
  })

  it('grades the selected question and rejects stale question IDs before saving an evaluation', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    const headers = { authorization: `Bearer ${owner.token}` }
    const session = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    const question = session.json().questions[1]
    const llm = ports.createLLMProvider()
    const response = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload: { noteId: topic.id, questionId: question.id, explanationText: 'A binary search tree uses smaller values on the left and larger values on the right.' } })
    expect(response.statusCode).toBe(200)
    expect(response.json().answeredQuestionId).toBe(question.id)
    expect(vi.mocked(llm.evaluateFeynman)).toHaveBeenCalledWith(expect.objectContaining({ question: question.question }))
    const invalid = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload: { noteId: topic.id, questionId: 'missing-question', explanationText: 'An answer.' } })
    expect(invalid.statusCode).toBe(404)
    expect(await Evaluation.countDocuments({ noteId: fromPublicNoteId(topic.id) })).toBe(1)
  })
})
