import type { FastifyInstance } from 'fastify'
import { authGuard } from '../../shared/middleware/auth-guard.js'
import { validateQuery } from '../../shared/middleware/validate-query.js'
import { knowledgeGraphQuerySchema, type KnowledgeGraphQuery } from './analytics.schemas.js'
import {
  getDashboardSummary,
  getDueTodayNotes,
  getRetentionHealth,
} from './analytics.service.js'
import { getUserKnowledgeGraph } from './knowledge-graph.service.js'

export async function analyticsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/summary', { preHandler: authGuard }, async (request, reply) => {
    const summary = await getDashboardSummary(request.user!.id)
    return reply.send(summary)
  })

  app.get('/due-today', { preHandler: authGuard }, async (request, reply) => {
    const notes = await getDueTodayNotes(request.user!.id)
    return reply.send(notes)
  })

  app.get('/retention-health', { preHandler: authGuard }, async (request, reply) => {
    const retention = await getRetentionHealth(request.user!.id)
    return reply.send(retention)
  })

  app.get(
    '/knowledge-graph',
    { preHandler: [authGuard, validateQuery(knowledgeGraphQuerySchema)] },
    async (request, reply) => {
      const { subject } = request.query as KnowledgeGraphQuery
      const graph = await getUserKnowledgeGraph(request.user!.id, { subject })
      return reply.send(graph)
    },
  )
}
