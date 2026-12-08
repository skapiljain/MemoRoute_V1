import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { env, envSchema } from '../src/config/env.js'
import { createPaymentProvider } from '../src/shared/ports/index.js'
import { User } from '../src/models/User.js'
import { Note } from '../src/models/Note.js'
import { runDueReviewReminderJob } from '../src/workers/jobs/due-review-reminder.job.js'
import { createTestNote } from './helpers/notes.js'
import { buildApp } from '../src/app.js'
import { Subscription } from '../src/models/Subscription.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { registerTestUser } from './helpers/auth.js'
import { WhisperSTTProvider } from '../src/shared/ports/whisper-stt-provider.js'

describe('QA security regressions', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })

  it('QA-001: rejects unsigned Stripe events without mutating subscriptions', async () => {
    const owner = await registerTestUser(app)
    await Subscription.updateOne({ userId: fromPublicUserId(owner.user.id) }, { $set: { externalId: 'audit-subscription' } })
    const response = await app.inject({ method: 'POST', url: '/api/v1/webhooks/stripe', payload: { type: 'subscription.updated', data: { subscriptionId: 'audit-subscription', status: 'canceled' } } })
    expect(response.statusCode).toBe(503)
    expect((await Subscription.findOne({ externalId: 'audit-subscription' }))!.status).toBe('active')
  })

  it('QA-002: only one concurrent refresh can consume a token', async () => {
    const owner = await registerTestUser(app)
    const responses = await Promise.all(Array.from({ length: 8 }, () => app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: owner.refreshToken } })))
    expect(responses.filter(r => r.statusCode === 200)).toHaveLength(1)
    expect(responses.filter(r => r.statusCode === 401)).toHaveLength(7)
  })

  it.each(['/notes/bad-id', '/evaluations/bad-id', '/calendar/important-dates/bad-id', '/notifications/bad-id/read'])('QA-003: malformed identifiers return a client error: %s', async (url) => {
    const owner = await registerTestUser(app)
    const response = await app.inject({ method: url.endsWith('/read') ? 'PATCH' : url.includes('important-dates') ? 'DELETE' : 'GET', url: `/api/v1${url}`, headers: { authorization: `Bearer ${owner.token}` } })
    expect(response.statusCode).toBe(400)
  })

  it('QA-004: provider rejection bodies never enter logs', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('credential-canary', { status: 401 })))
    try {
      await expect(new WhisperSTTProvider('credential-canary').transcribe(Buffer.alloc(128), 'audio/webm')).rejects.toMatchObject({ kind: 'auth' })
      expect(JSON.stringify(log.mock.calls)).not.toContain('credential-canary')
    } finally { vi.unstubAllGlobals() }
  })

  it('QA-005: rejects registration passwords beyond bcrypt byte limit', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Audit', email: 'long-password@test.com', password: 'é'.repeat(37) } })
    expect(response.statusCode).toBe(400)
  })
  it('QA-007: production rejects the default or short JWT signing secret', () => {
    expect(envSchema.safeParse({ NODE_ENV: 'production' }).success).toBe(false)
    expect(envSchema.safeParse({ NODE_ENV: 'production', JWT_SECRET: 'short-secret' }).success).toBe(false)
    expect(envSchema.safeParse({ NODE_ENV: 'production', JWT_SECRET: 'audit-test-only-signing-secret-with-32-chars' }).success).toBe(true)
  })

  it('QA-008: production cannot grant paid access through mock checkout', () => {
    const previous = env.NODE_ENV
    env.NODE_ENV = 'production'
    try { expect(() => createPaymentProvider()).toThrow('Production payments are not configured.') }
    finally { env.NODE_ENV = previous }
  })

  it.each([
    ['Asia/Kolkata', '2026-12-01T20:00:00Z', '2026-12-02', 1],
    ['America/Los_Angeles', '2026-12-02T01:00:00Z', '2026-12-02', 0],
  ])('QA-009: reminders respect local day %s', async (zone, instant, due, expected) => {
    const owner = await registerTestUser(app)
    const topic = await createTestNote(app, owner)
    await User.updateOne({ _id: fromPublicUserId(owner.user.id) }, { $set: { 'calendarSettings.timeZone': zone } })
    await Note.updateOne({ _id: topic.id.replace('note_', '') }, { $set: { nextReviewDate: new Date(`${due}T00:00:00Z`) } })
    expect((await runDueReviewReminderJob(new Date(instant))).notificationsCreated).toBe(expected)
  })

  it('QA-014: partial deadline edits preserve priority and reject empty changes', async () => {
    const owner = await registerTestUser(app)
    const headers = { authorization: `Bearer ${owner.token}` }
    const created = await app.inject({ method: 'POST', url: '/api/v1/calendar/important-dates', headers, payload: { title: 'Exam', subject: 'CS', date: '2027-01-01', priority: 'high' } })
    const url = `/api/v1/calendar/important-dates/${created.json().id}`
    const updated = await app.inject({ method: 'PATCH', url, headers, payload: { title: 'Renamed' } })
    expect(updated.json().priority).toBe('high')
    expect((await app.inject({ method: 'PATCH', url, headers, payload: {} })).statusCode).toBe(400)
  })

  it('QA-015: OpenAPI loads independently of working directory', async () => {
    vi.spyOn(process, 'cwd').mockReturnValue('/tmp')
    const response = await app.inject({ method: 'GET', url: '/api/v1/openapi' })
    expect(response.statusCode).toBe(200)
    expect(response.body).toContain('openapi:')
  })

  it.each(['not-json', 'null', '{"text":42}'])('QA-016: malformed transcription response stays a typed provider error: %s', async (body) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200 })))
    try { await expect(new WhisperSTTProvider('test-key').transcribe(Buffer.alloc(128), 'audio/webm')).rejects.toMatchObject({ kind: 'upstream' }) }
    finally { vi.unstubAllGlobals() }
  })

})
