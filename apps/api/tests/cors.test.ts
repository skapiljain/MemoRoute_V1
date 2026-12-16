import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'

describe('Browser mutation preflights', () => {
  let app: FastifyInstance
  beforeAll(async () => { app = await buildApp() })
  afterAll(async () => { await app.close() })

  it.each([
    ['DELETE', '/api/v1/subjects/SPM'],
    ['DELETE', '/api/v1/subjects/SPM/resources/resource_example'],
    ['PATCH', '/api/v1/notes/note_example'],
    ['PUT', '/api/v1/calendar/settings'],
  ])('allows %s requests from the local frontend to %s', async (method, url) => {
    const response = await app.inject({ method: 'OPTIONS', url, headers: {
      origin: 'http://localhost:45002',
      'access-control-request-method': method,
      'access-control-request-headers': 'authorization,content-type',
    } })
    expect(response.statusCode).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:45002')
    expect(String(response.headers['access-control-allow-methods']).split(/\s*,\s*/)).toContain(method)
    expect(response.headers['access-control-allow-headers']).toBe('authorization,content-type')
  })

  it('does not grant access to untrusted origins', async () => {
    const response = await app.inject({ method: 'OPTIONS', url: '/api/v1/subjects/SPM', headers: {
      origin: 'https://untrusted.example',
      'access-control-request-method': 'DELETE',
      'access-control-request-headers': 'authorization,content-type',
    } })
    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })
})
