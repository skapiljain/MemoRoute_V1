import { z } from 'zod'
import { validateBody } from '../../shared/middleware/validate-body.js'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { authGuard } from '../../shared/middleware/auth-guard.js'
import { ApiError } from '../../shared/utils/api-error.js'
import {
  deleteSubjectStudyMaterial,
  listSubjectStudyMaterials,
  readSubjectStudyMaterialFile,
  uploadSubjectStudyMaterial,
} from '../notes/study-materials.service.js'
import { createSubject, listSubjectTopics, listSubjects } from './subjects.service.js'
import { deleteSubject } from './delete-subject.service.js'

async function readUpload(request: FastifyRequest) {
  if (!request.isMultipart()) {
    throw new ApiError(400, 'RESOURCE_FILE_REQUIRED', 'Upload a study material as multipart form data.')
  }
  try {
    for await (const part of request.parts()) {
      if (part.type !== 'file') continue
      if (part.fieldname !== 'file') {
        await part.toBuffer()
        continue
      }
      const buffer = await part.toBuffer()
      if (part.file.truncated) {
        throw new ApiError(413, 'RESOURCE_TOO_LARGE', 'Study materials must be 10 MB or smaller.')
      }
      return { originalName: part.filename, mimeType: part.mimetype, buffer }
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    const multipartError = error as { code?: string; statusCode?: number }
    if (multipartError.code === 'FST_REQ_FILE_TOO_LARGE' || multipartError.statusCode === 413) {
      throw new ApiError(413, 'RESOURCE_TOO_LARGE', 'Study materials must be 10 MB or smaller.')
    }
    throw error
  }
  throw new ApiError(400, 'RESOURCE_FILE_REQUIRED', 'Choose a study material file to upload.')
}

function encodeFileName(name: string): string {
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `filename*=UTF-8''${encoded}`
}

export async function subjectsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authGuard)

  app.post('/', { preHandler: validateBody(z.object({ name: z.string().trim().min(1).max(120) })) }, async (request, reply) => reply.status(201).send(await createSubject(request.user!.id, (request.body as { name: string }).name)))

  app.get('/', async (request, reply) => reply.send(await listSubjects(request.user!.id)))

  app.delete('/:subject', async (request, reply) => {
    const { subject } = request.params as { subject: string }
    return reply.send(await deleteSubject(request.user!.id, subject))
  })

  app.get('/:subject/topics', async (request, reply) => {
    const { subject } = request.params as { subject: string }
    return reply.send(await listSubjectTopics(request.user!.id, subject))
  })

  app.get('/:subject/resources', async (request, reply) => {
    const { subject } = request.params as { subject: string }
    return reply.send(await listSubjectStudyMaterials(request.user!.id, subject))
  })

  app.post('/:subject/resources', async (request, reply) => {
    const { subject } = request.params as { subject: string }
    const file = await readUpload(request)
    const material = await uploadSubjectStudyMaterial(
      request.user!.id,
      subject,
      file.originalName,
      file.mimeType,
      file.buffer,
    )
    return reply.status(201).send(material)
  })

  app.get('/:subject/resources/:resourceId/file', async (request, reply) => {
    const { subject, resourceId } = request.params as { subject: string; resourceId: string }
    const file = await readSubjectStudyMaterialFile(request.user!.id, subject, resourceId)
    const query = request.query as { disposition?: string }
    const inline = query.disposition === 'inline' && /^(application\/pdf|image\/|text\/plain|text\/markdown)/.test(file.mimeType)
    const disposition = inline ? 'inline' : 'attachment'
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `${disposition}; ${encodeFileName(file.originalName)}`)
      .header('Cache-Control', 'private, no-store')
      .send(file.buffer)
  })

  app.delete('/:subject/resources/:resourceId', async (request, reply) => {
    const { subject, resourceId } = request.params as { subject: string; resourceId: string }
    return reply.send(await deleteSubjectStudyMaterial(request.user!.id, subject, resourceId))
  })
}
