import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { applyLectorCalibration } from '../src/shared/ports/lector-calibration.service.js'
import type { FeynmanEvaluationAssessment } from '../src/shared/ports/llm-provider.js'
import * as ports from '../src/shared/ports/index.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

const longExplanation =
  'Mitochondria synthesize ATP through oxidative phosphorylation by transferring electrons down the respiratory chain to establish a proton electrochemical gradient across the inner mitochondrial membrane, which then drives ATP synthase to phosphorylate ADP into usable cellular energy for metabolic reactions.'

function strongAssessment(): FeynmanEvaluationAssessment {
  return {
    correctness: 92,
    clarity: 88,
    completeness: 90,
    feedback: {
      strengths: ['Accurate explanation of oxidative phosphorylation'],
      missingConcepts: [],
      improvementTip: 'Keep connecting the proton gradient to ATP synthase.',
    },
    subConcepts: [
      { name: 'Proton gradient', covered: true, score: 92 },
      { name: 'ATP synthase', covered: true, score: 88 },
    ],
    misconceptions: [],
    nextPrompt: 'What happens if the inner mitochondrial membrane becomes leaky to protons?',
  }
}

describe('Phase 3 — Semantic-grounded calibration and SM-2 revision scheduling', () => {
  let app: FastifyInstance
  const originalEmbeddingEnabled = process.env.EMBEDDING_ENABLED
  const originalApiKey = process.env.OPENAI_API_KEY

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    await app.close()
  })

  afterEach(() => {
    process.env.EMBEDDING_ENABLED = originalEmbeddingEnabled
    process.env.OPENAI_API_KEY = originalApiKey
    vi.restoreAllMocks()
  })

  it('caps correctness and completeness when semantic alignment with subject notes is low', () => {
    const low = applyLectorCalibration(strongAssessment(), longExplanation, {
      retrievalMode: 'openai_semantic',
      semanticAlignment: 0.18,
    })

    expect(low.correctness).toBe(50)
    expect(low.completeness).toBe(45)
    expect(low.lectorScore).toBe(6)
    expect(low.calibrationSignals).toContain('low_semantic_alignment_cap')

    const partial = applyLectorCalibration(strongAssessment(), longExplanation, {
      retrievalMode: 'openai_semantic',
      semanticAlignment: 0.34,
    })

    expect(partial.correctness).toBe(75)
    expect(partial.completeness).toBe(70)
    expect(partial.calibrationSignals).toContain('partial_semantic_alignment_cap')

    const high = applyLectorCalibration(strongAssessment(), longExplanation, {
      retrievalMode: 'openai_semantic',
      semanticAlignment: 0.89,
    })

    expect(high.correctness).toBe(92)
    expect(high.completeness).toBe(90)
    expect(high.lectorScore).toBe(9)
    expect(high.calibrationSignals).toBeUndefined()
  })

  it('advances SM-2 intervals across strong evaluations and resets on weak recall', async () => {
    const session = await registerTestUser(app, { email: 'phase3-sm2@test.com' })

    // Switch user to skill mode so exam compression does not override SM-2 intervals
    const settingsRes = await app.inject({
      method: 'POST',
      url: '/api/v1/calendar/settings',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { studyMode: 'skill' },
    })
    expect(settingsRes.statusCode).toBe(200)

    const note = await createTestNote(app, session, {
      title: 'Cellular Respiration',
      subject: 'Biology',
      content: 'Mitochondria synthesize ATP via oxidative phosphorylation across a proton gradient.',
    })

    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => strongAssessment()),
    })

    // 1st strong evaluation -> interval = 1, repetition = 1
    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { noteId: note.id, explanationText: longExplanation },
    })
    expect(firstRes.statusCode).toBe(200)
    expect(firstRes.json().retentionImpact.intervalDays).toBe(1)

    // 2nd strong evaluation -> interval = 6, repetition = 2
    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { noteId: note.id, explanationText: longExplanation },
    })
    expect(secondRes.statusCode).toBe(200)
    const secondBody = secondRes.json()
    expect(secondBody.retentionImpact.intervalDays).toBe(6)
    expect(secondBody.retentionImpact.reason).toContain('Scheduled in 6 days')

    const traceRes = await app.inject({
      method: 'GET',
      url: `/api/v1/evaluations/${secondBody.evaluationId}/pipeline`,
      headers: { authorization: `Bearer ${session.token}` },
    })
    expect(traceRes.statusCode).toBe(200)
    const scheduleStage = traceRes.json().stages.find(
      (stage: { name: string }) => stage.name === 'schedule_revision',
    )
    expect(scheduleStage?.meta?.previousInterval).toBe(1)
    expect(scheduleStage?.meta?.previousRepetition).toBe(1)
    expect(scheduleStage?.meta?.intervalDays).toBe(6)
    expect(scheduleStage?.meta?.repetition).toBe(2)

    // Due today should no longer contain this note (nextReviewDate is +6 days)
    const dueRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/due-today',
      headers: { authorization: `Bearer ${session.token}` },
    })
    expect(dueRes.statusCode).toBe(200)
    expect(dueRes.json().some((item: { id: string }) => item.id === note.id)).toBe(false)

    // 3rd evaluation with weak recall -> quality < 3 resets repetition to 0 and interval to 1
    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => ({
        correctness: 25,
        clarity: 35,
        completeness: 20,
        feedback: {
          strengths: [],
          missingConcepts: ['Proton gradient', 'ATP synthase'],
          improvementTip: 'Review how proton gradients power ATP synthase.',
        },
        subConcepts: [{ name: 'Proton gradient', covered: false, score: 20 }],
        misconceptions: ['Confused glycolysis with oxidative phosphorylation'],
        nextPrompt: 'Where does the proton gradient form?',
      })),
    })

    const weakRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { noteId: note.id, explanationText: longExplanation },
    })
    expect(weakRes.statusCode).toBe(200)
    const weakBody = weakRes.json()
    expect(weakBody.lectorScore).toBeLessThan(5)
    expect(weakBody.retentionImpact.intervalDays).toBe(1)
    expect(weakBody.retentionImpact.reason).toContain('Reset to 1 day')
  })

  it('compresses SM-2 interval when exam target date is approaching and records compression in pipeline trace', async () => {
    const session = await registerTestUser(app, { email: 'phase3-exam@test.com' })
    const examDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    const settingsRes = await app.inject({
      method: 'POST',
      url: '/api/v1/calendar/settings',
      headers: { authorization: `Bearer ${session.token}` },
      payload: {
        studyMode: 'exam',
        examTargetDate: examDate,
        examTitle: 'Biology Midterm',
      },
    })
    expect(settingsRes.statusCode).toBe(200)

    const note = await createTestNote(app, session, {
      title: 'Photosynthesis',
      subject: 'Biology',
      content: 'Chloroplasts capture photons to drive ATP and NADPH synthesis.',
    })

    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => strongAssessment()),
    })

    // First review sets repetition=1, interval=1; second review has base SM-2 interval=6,
    // which exam compression (5 days left -> max 1 day) compresses down to 1 day.
    await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { noteId: note.id, explanationText: longExplanation },
    })

    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: { noteId: note.id, explanationText: longExplanation },
    })
    expect(secondRes.statusCode).toBe(200)
    const body = secondRes.json()
    expect(body.retentionImpact.intervalDays).toBeLessThanOrEqual(2)
    expect(body.retentionImpact.reason).toContain('exam date')

    const traceRes = await app.inject({
      method: 'GET',
      url: `/api/v1/evaluations/${body.evaluationId}/pipeline`,
      headers: { authorization: `Bearer ${session.token}` },
    })
    const scheduleStage = traceRes.json().stages.find(
      (stage: { name: string }) => stage.name === 'schedule_revision',
    )
    expect(scheduleStage?.meta?.baseInterval).toBe(6)
    expect(scheduleStage?.meta?.compressedByExam).toBe(true)
    expect(scheduleStage?.meta?.intervalDays).toBeLessThanOrEqual(2)
  })
})
