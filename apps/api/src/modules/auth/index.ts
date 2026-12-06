import rateLimit from '@fastify/rate-limit'
import type { FastifyInstance } from 'fastify'
import { ApiError } from '../../shared/utils/api-error.js'
import { authRoutes } from './auth.routes.js'

export async function authModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (scopedApp) => {
      if (process.env.NODE_ENV !== 'test') {
        await scopedApp.register(rateLimit, {
          max: 5,
          timeWindow: '1 minute',
          errorResponseBuilder: () => new ApiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again later.'),
        })
      }

      await scopedApp.register(authRoutes)
    },
    { prefix: '/api/v1/auth' },
  )
}
