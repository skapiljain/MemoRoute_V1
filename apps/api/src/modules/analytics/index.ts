import { z } from 'zod'
import { authGuard } from '../../shared/middleware/auth-guard.js'
import { validateQuery } from '../../shared/middleware/validate-query.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { getRetentionHistory } from './retention-history.service.js'
import type { FastifyInstance } from 'fastify'
import { analyticsRoutes } from './analytics.routes.js'

export async function analyticsModule(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/analytics/retention', { preHandler: [authGuard, validateQuery(z.object({ range: z.enum(['7', '30', '90', 'all']).default('30'), subject: z.string().trim().min(1).max(120).optional() }))] }, async request => {
    const query = request.query as { range: string; subject?: string }
    return getRetentionHistory(fromPublicUserId(request.user!.id).toString(), query.range, query.subject)
  })
  await app.register(analyticsRoutes, { prefix: '/api/v1/dashboard' })
}
