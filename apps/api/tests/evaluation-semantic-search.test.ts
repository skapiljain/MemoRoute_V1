import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import { buildEvaluationEvidence } from '../src/modules/evaluations/evaluation-evidence.service.js'
import { embedTexts } from '../src/shared/ai/embedding.service.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

function conceptualVector(text: string): number[] {
  const lower = text.toLowerCase()
  let v0 = 0.05
  let v1 = 0.05
  let v2 = 0.05
  let v3 = 0.05

  if (/(atp|energy currency|mitochondri|oxidative|proton|synthesize|cellular)/.test(lower)) {
    v0 += 0.9
  }
  if (/(nadh|fadh2|electron carrier|inner.*membrane|chain|transport)/.test(lower)) {
    v1 += 0.9
  }
  if (/(entropy|thermodynamics|heat|kelvin)/.test(lower)) {
    v2 += 0.9
  }
  if (/(binary|tree|bst|left|right)/.test(lower)) {
    v3 += 0.9
  }

  return [v0, v1, v2, v3]
}

describe('Phase 2 — Subject-scoped OpenAI semantic search', () => {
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

  it('batches OpenAI embedding requests and handles empty strings cleanly', async () => {
    process.env.EMBEDDING_ENABLED = 'true'
    process.env.OPENAI_API_KEY = 'test-openai-key'

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { input: string[] }
      return new Response(
        JSON.stringify({
          data: body.input.map((text, index) => ({
            index,
            embedding: conceptualVector(text),
          })),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const vectors = await embedTexts(['Mitochondria synthesize ATP', '   ', 'Electron transport chain'])
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(vectors).toHaveLength(3)
    expect(vectors[0]?.[0]).toBeGreaterThan(0.5)
    expect(vectors[1]?.every((value) => value === 0)).toBe(true)
    expect(vectors[2]?.[1]).toBeGreaterThan(0.5)
  })

  it('retrieves conceptually matching notes within the same subject, caches chunk vectors, and isolates users/subjects', async () => {
    const owner = await registerTestUser(app, { email: 'semantic-owner@test.com' })
    const intruder = await registerTestUser(app, { email: 'semantic-intruder@test.com' })

    const target = await createTestNote(app, owner, {
      title: 'Cellular Respiration',
      subject: 'Biology',
      content: 'Mitochondria generate ATP via oxidative phosphorylation across a proton gradient.',
    })
    const relatedBio = await createTestNote(app, owner, {
      title: 'Coenzyme Carriers',
      subject: 'Biology',
      content: 'NADH and FADH2 deliver high-energy electrons into the inner mitochondrial membrane chain.',
    })
    await createTestNote(app, owner, {
      title: 'Thermodynamics',
      subject: 'Physics',
      content: 'Entropy measures energy dispersal in closed thermal systems.',
    })
    await createTestNote(app, intruder, {
      title: 'Private Biology',
      subject: 'Biology',
      content: 'Mitochondria synthesize ATP for intruder private biology notes.',
    })

    process.env.EMBEDDING_ENABLED = 'true'
    process.env.OPENAI_API_KEY = 'test-openai-key'

    const embedBatchCalls: number[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('/embeddings')) {
        const body = JSON.parse(String(init?.body)) as { input: string[] }
        embedBatchCalls.push(body.input.length)
        return new Response(
          JSON.stringify({
            data: body.input.map((text, index) => ({
              index,
              embedding: conceptualVector(text),
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      throw new Error(`Unexpected fetch URL in test: ${String(url)}`)
    })

    const targetDoc = await Note.findOne({
      _id: fromPublicNoteId(target.id),
      userId: fromPublicUserId(owner.user.id),
    })
    expect(targetDoc).toBeTruthy()

    const paraphrasedAnswer =
      'Energy currency molecules are produced when electron carriers feed the inner organelle membrane.'
    const first = await buildEvaluationEvidence(owner.user.id, targetDoc!, paraphrasedAnswer)

    expect(first.retrievalMode).toBe('openai_semantic')
    expect(first.semanticAlignment).toBeGreaterThan(0.8)
    expect(first.matchedSubjectNotesCount).toBe(2)
    expect(first.sourcesUsed.map((source) => source.id)).toContain(target.id)
    expect(first.sourcesUsed.map((source) => source.id)).toContain(relatedBio.id)
    expect(first.sourcesUsed.every((source) => !source.title.includes('Thermodynamics'))).toBe(true)
    expect(first.sourcesUsed.every((source) => !source.title.includes('Private Biology'))).toBe(true)
    expect(first.sourcesUsed.every((source) => typeof source.similarity === 'number')).toBe(true)
    expect(embedBatchCalls[0]).toBe(3) // 1 answer + 2 subject note chunks

    // Second evaluation on the same subject reuses cached chunk vectors and embeds ONLY the new answer
    const second = await buildEvaluationEvidence(
      owner.user.id,
      targetDoc!,
      'Cells synthesize ATP using electron carriers along the inner membrane.',
    )
    expect(second.retrievalMode).toBe('openai_semantic')
    expect(embedBatchCalls[1]).toBe(1)
  })

  it('persists semanticAlignment and retrievalMode on evaluation and exposes them in pipeline trace', async () => {
    const session = await registerTestUser(app, { email: 'semantic-eval@test.com' })
    const note = await createTestNote(app, session, {
      title: 'Cellular Energy',
      subject: 'Biology',
      content: 'Mitochondria synthesize ATP using an electrochemical gradient.',
    })

    process.env.EMBEDDING_ENABLED = 'true'
    process.env.OPENAI_API_KEY = 'test-openai-key'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('/embeddings')) {
        const body = JSON.parse(String(init?.body)) as { input: string[] }
        return new Response(
          JSON.stringify({
            data: body.input.map((text, index) => ({
              index,
              embedding: conceptualVector(text),
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      throw new Error(`Unexpected fetch URL in test: ${String(url)}`)
    })

    const evalRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: {
        noteId: note.id,
        explanationText:
          'Cells synthesize ATP inside mitochondria by using energy from a gradient across the membrane.',
      },
    })

    expect(evalRes.statusCode).toBe(200)
    const body = evalRes.json()
    expect(body.retrievalMode).toBe('openai_semantic')
    expect(body.semanticAlignment).toBeGreaterThan(0.8)
    expect(body.sourcesUsed[0].scope).toBe('target_note')
    expect(body.sourcesUsed[0].similarity).toBeGreaterThan(0.8)

    const traceRes = await app.inject({
      method: 'GET',
      url: `/api/v1/evaluations/${body.evaluationId}/pipeline`,
      headers: { authorization: `Bearer ${session.token}` },
    })

    expect(traceRes.statusCode).toBe(200)
    const trace = traceRes.json()
    const evidenceStage = trace.stages.find(
      (stage: { name: string }) => stage.name === 'evidence_retrieval',
    )
    expect(evidenceStage?.meta?.retrievalMode).toBe('openai_semantic')
    expect(evidenceStage?.meta?.semanticAlignment).toBe(body.semanticAlignment)
    expect(evidenceStage?.meta?.matchedSubjectNotesCount).toBe(1)
  })

  it('falls back to lexical retrieval cleanly when embeddings are disabled', async () => {
    process.env.EMBEDDING_ENABLED = 'false'
    const session = await registerTestUser(app, { email: 'lexical-fallback@test.com' })
    const note = await createTestNote(app, session, {
      title: 'Photosynthesis',
      subject: 'Biology',
      content: 'Chloroplasts capture light energy to convert carbon dioxide and water into glucose.',
    })

    const evalRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: {
        noteId: note.id,
        explanationText: 'Chloroplasts use light energy to produce glucose from carbon dioxide.',
      },
    })

    expect(evalRes.statusCode).toBe(200)
    const body = evalRes.json()
    expect(body.retrievalMode).toBe('lexical_fallback')
    expect(body.semanticAlignment).toBeUndefined()
  })
})
