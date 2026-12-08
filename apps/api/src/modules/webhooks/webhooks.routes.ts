import type { FastifyInstance } from 'fastify'
import { ApiError } from '../../shared/utils/api-error.js'

export async function webhooksRoutes(app: FastifyInstance): Promise<void> {
  app.post('/stripe', async () => {
    // Stripe checkout is not implemented. Until raw-body signature verification
    // is configured, no external event may change billing state.
    throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', 'Stripe webhooks are not configured.')
  })
}
