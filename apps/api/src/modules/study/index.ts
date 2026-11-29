import multipart from '@fastify/multipart'
import type { FastifyInstance } from 'fastify'
import { studyRoutes } from './study.routes.js'

export async function studyModule(app: FastifyInstance) {
  await app.register(async (scoped) => {
    await scoped.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 8 } })
    await scoped.register(studyRoutes)
  }, { prefix: '/api/v1/study' })
}
