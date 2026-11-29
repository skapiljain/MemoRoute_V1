import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { authGuard } from '../../shared/middleware/auth-guard.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { answerQuiz, createStudyNote, generateQuiz, listTopicAttempts } from './study.service.js'

const createBody = z.object({ title: z.string().trim().min(1).max(200), subject: z.string().trim().min(1).max(120), text: z.string().max(250_000).optional() })
const quizBody = z.object({ count: z.number().int().min(1).max(20).default(5), type: z.enum(['mcq', 'true_false', 'fill_blank', 'short_answer', 'long_answer', 'flashcard']), difficulty: z.enum(['easy', 'medium', 'hard']) })
const answerBody = z.object({ questionId: z.string().min(1), answer: z.string().trim().min(1).max(20_000), mode: z.enum(['text', 'speech']).default('text'), responseTimeMs: z.number().int().nonnegative().optional() })

async function readMaterial(request: FastifyRequest) {
  if (!request.isMultipart()) throw new ApiError(400, 'MULTIPART_REQUIRED', 'Send the material as a multipart form.')
  const fields: Record<string, string> = {}
  let file: { filename: string; mimetype: string; buffer: Buffer } | undefined
  try {
    for await (const part of request.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'file') { await part.toBuffer(); continue }
        file = { filename: part.filename, mimetype: part.mimetype, buffer: await part.toBuffer() }
      } else fields[part.fieldname] = String(part.value)
    }
  } catch (error) {
    const candidate = error as { code?: string; statusCode?: number }
    if (candidate.code === 'FST_REQ_FILE_TOO_LARGE' || candidate.statusCode === 413) throw new ApiError(413, 'FILE_TOO_LARGE', 'Study files must be 10 MB or smaller.')
    throw error
  }
  const parsed = createBody.safeParse({ title: fields.title, subject: fields.subject, text: fields.text })
  if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Topic, subject, and valid study text are required.', parsed.error.flatten().fieldErrors)
  return { ...parsed.data, ...(file ? { file } : {}) }
}

export async function studyRoutes(app: FastifyInstance) {
  app.post('/materials', { preHandler: authGuard }, async (request, reply) => {
    return reply.status(201).send(await createStudyNote(request.user!.id, await readMaterial(request)))
  })

  app.post('/:noteId/questions', { preHandler: authGuard }, async (request, reply) => {
    const params = request.params as { noteId: string }
    const parsed = quizBody.safeParse(request.body)
    if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a question type, difficulty, and count.', parsed.error.flatten().fieldErrors)
    return reply.send(await generateQuiz(request.user!.id, params.noteId, parsed.data))
  })

  app.post('/:noteId/answer', { preHandler: authGuard }, async (request, reply) => {
    const params = request.params as { noteId: string }
    const parsed = answerBody.safeParse(request.body)
    if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'A question and answer are required.', parsed.error.flatten().fieldErrors)
    return reply.send(await answerQuiz(request.user!.id, params.noteId, parsed.data))
  })

  app.get('/:noteId/attempts', { preHandler: authGuard }, async (request, reply) => {
    const params = request.params as { noteId: string }
    return reply.send(await listTopicAttempts(request.user!.id, params.noteId))
  })
}
