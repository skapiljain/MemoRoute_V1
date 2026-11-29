import type { FastifyInstance, FastifyRequest } from 'fastify'
import { authGuard } from '../../shared/middleware/auth-guard.js'
import { validateBody } from '../../shared/middleware/validate-body.js'
import { validateQuery } from '../../shared/middleware/validate-query.js'
import { ApiError } from '../../shared/utils/api-error.js'
import {
  createNoteBodySchema,
  practiceSessionBodySchema,
  generatePracticeQuestionsBodySchema,
  addPracticeQuestionBodySchema,
  updatePracticeQuestionBodySchema,
  listNotesQuerySchema,
  updateNoteBodySchema,
  type CreateNoteBody,
  type ListNotesQuery,
  type UpdateNoteBody,
} from './notes.schemas.js'
import {
  addPracticeQuestionToNote,
  preparePracticeSession,
  getActivePracticeSession,
  createNote,
  deleteNote,
  generatePracticeQuestionsForNote,
  getNote,
  listNotes,
  recalculateNoteSchedule,
  reindexNoteEmbeddings,
  updateNote,
  updatePracticeQuestionOnNote,
} from './notes.service.js'
import {
  createTextMaterialSchema,
  updateMaterialSchema,
  type CreateTextMaterialBody,
  type UpdateMaterialBody,
} from './study-materials.schemas.js'
import {
  createTextStudyMaterial,
  deleteStudyMaterial,
  getStudyMaterial,
  listStudyMaterials,
  updateStudyMaterial,
  uploadStudyMaterial,
} from './study-materials.service.js'

async function readStudyMaterialUpload(request: FastifyRequest) {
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

export async function notesRoutes(app: FastifyInstance): Promise<void> {
  const guard = { preHandler: authGuard }

  app.get(
    '/',
    {
      preHandler: [authGuard, validateQuery(listNotesQuerySchema)],
    },
    async (request, reply) => {
      const query = request.query as ListNotesQuery
      const notes = await listNotes(request.user!.id, query)
      return reply.send(notes)
    },
  )

  app.post('/reindex-embeddings', guard, async (request, reply) => {
    const result = await reindexNoteEmbeddings(request.user!.id)
    return reply.send(result)
  })

  app.get('/:id/practice-session/active', guard, async (request) => {
    const { id } = request.params as { id: string }
    return getActivePracticeSession(request.user!.id, id)
  })

  app.post('/:id/practice-session', {
    preHandler: [authGuard, validateBody(practiceSessionBodySchema)],
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { count } = request.body as { count: number }
    return reply.send(await preparePracticeSession(request.user!.id, id, count))
  })

  app.post(
    '/:id/practice-questions/generate',
    { preHandler: [authGuard, validateBody(generatePracticeQuestionsBodySchema)] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = request.body as { count?: number; append?: boolean }
      const note = await generatePracticeQuestionsForNote(request.user!.id, id, body)
      return reply.send(note)
    },
  )

  app.post(
    '/:id/practice-questions',
    { preHandler: [authGuard, validateBody(addPracticeQuestionBodySchema)] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = request.body as { question: string }
      const note = await addPracticeQuestionToNote(request.user!.id, id, body.question)
      return reply.status(201).send(note)
    },
  )

  app.patch(
    '/:id/practice-questions/:questionId',
    { preHandler: [authGuard, validateBody(updatePracticeQuestionBodySchema)] },
    async (request, reply) => {
      const { id, questionId } = request.params as { id: string; questionId: string }
      const body = request.body as { adopted?: boolean; score?: number }
      const note = await updatePracticeQuestionOnNote(request.user!.id, id, questionId, body)
      return reply.send(note)
    },
  )

  app.get('/:id/materials', guard, async (request, reply) => {
    const { id } = request.params as { id: string }
    return reply.send(await listStudyMaterials(request.user!.id, id))
  })

  app.post('/:id/materials', guard, async (request, reply) => {
    const { id } = request.params as { id: string }
    const file = await readStudyMaterialUpload(request)
    const material = await uploadStudyMaterial(
      request.user!.id,
      id,
      file.originalName,
      file.mimeType,
      file.buffer,
    )
    return reply.status(201).send(material)
  })

  app.post(
    '/:id/materials/text',
    { preHandler: [authGuard, validateBody(createTextMaterialSchema)] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = request.body as CreateTextMaterialBody
      return reply.status(201).send(await createTextStudyMaterial(request.user!.id, id, body))
    },
  )

  app.get('/:id/materials/:resourceId', guard, async (request, reply) => {
    const { id, resourceId } = request.params as { id: string; resourceId: string }
    return reply.send(await getStudyMaterial(request.user!.id, id, resourceId))
  })

  app.patch(
    '/:id/materials/:resourceId',
    { preHandler: [authGuard, validateBody(updateMaterialSchema)] },
    async (request, reply) => {
      const { id, resourceId } = request.params as { id: string; resourceId: string }
      const body = request.body as UpdateMaterialBody
      return reply.send(await updateStudyMaterial(request.user!.id, id, resourceId, body))
    },
  )

  app.delete('/:id/materials/:resourceId', guard, async (request, reply) => {
    const { id, resourceId } = request.params as { id: string; resourceId: string }
    return reply.send(await deleteStudyMaterial(request.user!.id, id, resourceId))
  })

  app.get('/:id', guard, async (request, reply) => {
    const { id } = request.params as { id: string }
    const note = await getNote(request.user!.id, id)
    return reply.send(note)
  })

  app.post(
    '/',
    { preHandler: [authGuard, validateBody(createNoteBodySchema)] },
    async (request, reply) => {
      const body = request.body as CreateNoteBody
      const note = await createNote(request.user!.id, body)
      return reply.status(201).send(note)
    },
  )

  app.patch(
    '/:id',
    { preHandler: [authGuard, validateBody(updateNoteBodySchema)] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = request.body as UpdateNoteBody
      const note = await updateNote(request.user!.id, id, body)
      return reply.send(note)
    },
  )

  app.post('/:id/recalculate', guard, async (request, reply) => {
    const { id } = request.params as { id: string }
    const note = await recalculateNoteSchedule(request.user!.id, id)
    return reply.send(note)
  })

  app.delete('/:id', guard, async (request, reply) => {
    const { id } = request.params as { id: string }
    const result = await deleteNote(request.user!.id, id)
    return reply.send(result)
  })
}
