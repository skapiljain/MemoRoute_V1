import type { FastifyInstance } from 'fastify'
import multipart from '@fastify/multipart'
import { subjectsRoutes } from './subjects.routes.js'

export async function subjectsModule(app: FastifyInstance): Promise<void> {
  await app.register(
    async (scopedApp) => {
      await scopedApp.register(multipart, {
        limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 },
      })
      await scopedApp.register(subjectsRoutes)
    },
    { prefix: '/api/v1/subjects' },
  )
}
