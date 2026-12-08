import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import cron from 'node-cron'
import { startWorkerScheduler } from '../src/workers/scheduler.js'
import { GeminiLLMProvider } from '../src/shared/ports/gemini-llm-provider.js'
import { env } from '../src/config/env.js'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'
import * as embeddings from '../src/shared/ai/embedding.service.js'

describe('QA workflow regressions', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })
  it('QA-017: semantic search serializes persisted Mongoose notes', async () => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    await Note.updateOne({ _id: fromPublicNoteId(topic.id) }, { $set: { embedding: [1, 0] } })
    vi.spyOn(embeddings, 'embedText').mockResolvedValue([1, 0])
    const response = await app.inject({ method: 'GET', url: '/api/v1/notes?search=trees&searchMode=semantic', headers: { authorization: `Bearer ${owner.token}` } })
    expect(response.statusCode).toBe(200)
    expect(response.json()[0]).toMatchObject({ id: topic.id, title: topic.title, similarity: 1 })
    expect(response.json()[0]).not.toHaveProperty('_doc')
  })
  it('QA-AUTH-01: authentication rate limit is active outside test mode', async () => {
    const old = process.env.NODE_ENV
    let limited: FastifyInstance | undefined
    try {
      process.env.NODE_ENV = 'development'
      limited = await buildApp()
      const codes = []
      for (let i = 0; i < 6; i++) codes.push((await limited.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'missing@test.com', password: 'wrong' } })).statusCode)
      expect(codes).toEqual([401, 401, 401, 401, 401, 429])
    } finally { process.env.NODE_ENV = old; await limited?.close() }
  })

  it('QA-022: scheduled jobs explicitly use UTC regardless of host timezone', () => {
    const stop = vi.fn()
    const schedule = vi.spyOn(cron, 'schedule').mockReturnValue({ stop } as unknown as ReturnType<typeof cron.schedule>)
    const scheduler = startWorkerScheduler({ info: vi.fn(), error: vi.fn() })
    expect(schedule).toHaveBeenCalledTimes(2)
    for (const call of schedule.mock.calls) expect(call[2]).toMatchObject({ timezone: 'UTC' })
    scheduler.stop()
    expect(stop).toHaveBeenCalledTimes(2)
  })

  it('QA-004: other provider errors omit upstream bodies that can contain credentials', async () => {
    const enabled = env.EMBEDDING_ENABLED
    vi.stubGlobal('fetch', vi.fn(async () => new Response('credential-canary', { status: 401 })))
    env.EMBEDDING_ENABLED = true
    try {
      await expect(embeddings.embedText('Search text')).rejects.toMatchObject({ message: 'Embedding request failed (401)' })
      await expect(new GeminiLLMProvider('fixture-key').evaluateFeynman({ topic: 'Trees', sourceContent: 'Ordering', userExplanation: 'Small keys left' })).rejects.toMatchObject({ message: 'Gemini API error (401)' })
    } finally { env.EMBEDDING_ENABLED = enabled; vi.unstubAllGlobals() }
  })

})
