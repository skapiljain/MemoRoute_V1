import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { env } from '../../config/env.js'
import { features } from '../../config/features.js'
import { getDatabaseStatus, pingDatabase } from '../../db/connection.js'

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  const handler = async (_request: FastifyRequest, reply: FastifyReply) => {
    const databaseReachable = await pingDatabase()

    reply.status(databaseReachable ? 200 : 503)
    return {
      status: databaseReachable ? 'ok' : 'degraded',
      version: env.API_VERSION,
      environment: env.NODE_ENV,
      database: databaseReachable ? 'connected' : getDatabaseStatus(),
      features,
      timestamp: new Date().toISOString(),
    }
  }

  app.get('/api/health', handler)
  app.get('/api/v1/health', handler)
  app.get('/api/v1/health/live', async () => ({ status: 'alive' }))
}
