import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { env } from '../src/config/env.js'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import { Evaluation } from '../src/models/Evaluation.js'
import { PipelineRun } from '../src/models/PipelineRun.js'
import { getTodayEvaluationCount } from '../src/modules/billing/usage-policy.service.js'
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

  it('scores confirmed transcripts as text on Starter without STT, audio storage, or duplicate retry charges', async () => {
    const owner = await registerTestUser(app, { email: 'practice-transcript@test.com' })
    const topic = await createTestNote(app, owner)
    const headers = { authorization: `Bearer ${owner.token}` }
    const prepared = await app.inject({ method: 'POST', url: `/api/v1/notes/${topic.id}/practice-session`, headers, payload: { count: 3 } })
    expect(prepared.statusCode).toBe(200)
    const { sessionId, questions } = prepared.json()
    const confirmed = 'Learner correction: a binary search tree stores smaller keys in the left subtree and larger keys in the right subtree.'
    const llm = ports.createLLMProvider()
    const stt = ports.createSTTProvider()
    const payload = { noteId: topic.id, sessionId, questionId: questions[0].id, explanationText: `  ${confirmed}  ` }

    const first = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload })
    expect(first.statusCode).toBe(200)
    expect(first.json().transcript).toBe(confirmed)
    expect(first.json().answeredQuestionId).toBe(questions[0].id)
    expect(llm.evaluateFeynman).toHaveBeenCalledWith(expect.objectContaining({ userExplanation: confirmed, question: questions[0].question }))

    const retry = await app.inject({ method: 'POST', url: '/api/v1/evaluations/feynman', headers, payload })
    expect(retry.statusCode).toBe(200)
    expect(retry.json().evaluationId).toBe(first.json().evaluationId)
    expect(llm.evaluateFeynman).toHaveBeenCalledTimes(1)
    expect(await getTodayEvaluationCount(owner.user.id)).toBe(1)

    for (const question of questions.slice(1)) {
      const response = await app.inject({
        method: 'POST', url: '/api/v1/evaluations/feynman', headers,
        payload: { ...payload, questionId: question.id, explanationText: confirmed },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().transcript).toBe(confirmed)
      expect(response.json().lectorScore).toBeGreaterThan(0)
    }

    expect(stt.transcribe).not.toHaveBeenCalled()
    expect(llm.evaluateFeynman).toHaveBeenCalledTimes(3)
    expect(await getTodayEvaluationCount(owner.user.id)).toBe(3)
    const saved = await Evaluation.find({ sessionId })
    expect(saved).toHaveLength(3)
    for (const evaluation of saved) {
      expect(evaluation.mode).toBe('text')
      expect(evaluation.transcript).toBe(confirmed)
      expect(evaluation.audioUrl).toBeUndefined()
    }
    const run = await PipelineRun.findOne({ refId: first.json().evaluationId }).orFail()
    expect(run.status).toBe('succeeded')
    expect(run.stages.map(stage => stage.name)).not.toContain('transcription')
    expect(run.stages.map(stage => stage.name)).not.toContain('audio_storage')
    const updated = await Note.findById(fromPublicNoteId(topic.id)).orFail()
    expect(updated.practiceCount).toBe(1)
    expect(updated.nextReviewDate).toBeInstanceOf(Date)
    expect(updated.practiceQuestions.every(question => question.score != null)).toBe(true)
    const subscription = await app.inject({ method: 'GET', url: '/api/v1/subscriptions/current', headers })
    expect(subscription.json().planId).toBe('starter')
  })
})
