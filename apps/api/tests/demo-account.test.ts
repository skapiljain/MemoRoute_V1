import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { env } from '../src/config/env.js'
import { User } from '../src/models/User.js'
import { buildApp } from '../src/app.js'
import { ensureDemoAccount } from '../src/modules/auth/demo-account.js'

describe('Persistent demo account', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    env.DEMO_ACCOUNT_ENABLED = false
    env.DEMO_ACCOUNT_PASSWORD = undefined
    await app.close()
  })

  it('initializes Alex once and authenticates through the stored password hash', async () => {
    env.DEMO_ACCOUNT_ENABLED = true
    env.DEMO_ACCOUNT_PASSWORD = 'AlexMorganDemo2026!'
    await ensureDemoAccount()
    const first = await User.findOne({ email: 'alex@memoroute.demo' })
    expect(first).toMatchObject({ name: 'Alex Morgan', demoAccount: true })
    expect(first?.passwordHash).not.toBe(env.DEMO_ACCOUNT_PASSWORD)

    await ensureDemoAccount()
    expect(await User.countDocuments({ email: 'alex@memoroute.demo' })).toBe(1)

    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/demo-login' })
    expect(login.statusCode).toBe(200)
    expect(login.json().user).toMatchObject({ name: 'Alex Morgan', email: 'alex@memoroute.demo' })

    const regularLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'alex@memoroute.demo', password: 'AlexMorganDemo2026!' },
    })
    expect(regularLogin.statusCode).toBe(200)
    expect(regularLogin.json().user.id).toBe(login.json().user.id)
  })
})
