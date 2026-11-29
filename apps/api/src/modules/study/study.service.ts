import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { ImportantDate } from '../../models/ImportantDate.js'
import { Note } from '../../models/Note.js'
import { QuizAttempt } from '../../models/QuizAttempt.js'
import { User } from '../../models/User.js'
import { extractStudyMaterial } from '../../shared/ai/study-material.js'
import { calculateRetentionScore, retentionScoreToQuality } from '../../shared/ai/retention-score.js'
import { createLLMProvider } from '../../shared/ports/index.js'
import { calculateNextReview } from '../analytics/spaced-repetition.service.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicNoteId, toPublicNoteId } from '../../shared/utils/note-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { serializeNote } from '../notes/notes.serializer.js'

const questionTypes = ['mcq', 'true_false', 'fill_blank', 'short_answer', 'long_answer', 'flashcard'] as const
const difficulties = ['easy', 'medium', 'hard'] as const
const questionSchema = z.object({
  question: z.string().trim().min(5),
  type: z.enum(questionTypes),
  difficulty: z.enum(difficulties),
  options: z.array(z.string().trim().min(1)).default([]),
  answer: z.string().trim().min(1),
  explanation: z.string().trim().default(''),
  sourceChunk: z.number().int().min(0).default(0),
})
const questionsSchema = z.object({ questions: z.array(questionSchema).min(1) })

function chunksFor(note: { sourceChunks?: string[]; content: string }): string[] {
  if (note.sourceChunks?.length) return note.sourceChunks
  return note.content.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
}

function makeFallbackQuestions(chunks: string[], type: typeof questionTypes[number], difficulty: typeof difficulties[number], count: number, startIndex = 0) {
  return Array.from({ length: count }, (_, index) => {
    const questionIndex = startIndex + index
    const fact = chunks[questionIndex % chunks.length]!.slice(0, 420)
    const firstWord = fact.match(/^\W*([\p{L}\p{N}-]+)/u)?.[1] ?? ''
    const blankedFact = firstWord ? fact.replace(firstWord, '_____') : fact
    const question = type === 'flashcard' ? `What should you remember about study point ${questionIndex + 1}?`
      : type === 'mcq' ? `Which option matches study point ${questionIndex + 1}?`
        : type === 'true_false' ? `True or false: ${fact}`
          : type === 'fill_blank' ? `Complete the statement: ${blankedFact}`
            : `Explain study point ${questionIndex + 1}: ${fact.slice(0, 120)}`
    const answer = type === 'true_false' ? 'True' : type === 'fill_blank' ? firstWord : fact
    return { question, type, difficulty, options: type === 'mcq' ? [fact, 'This point is unrelated to the topic', 'The opposite is always true', 'None of these ideas'] : type === 'true_false' ? ['True', 'False'] : [], answer, explanation: 'Use the source material to check your answer.', sourceChunk: questionIndex % chunks.length }
  })
}

async function generateWithOpenAI(
  title: string,
  chunks: string[],
  options: { count: number; type: typeof questionTypes[number]; difficulty: typeof difficulties[number] },
) {
  if (env.NODE_ENV === 'test') return makeFallbackQuestions(chunks, options.type, options.difficulty, options.count)
  const apiKey = env.OPENAI_API_KEY
  if (!apiKey) return makeFallbackQuestions(chunks, options.type, options.difficulty, options.count)
  const baseUrl = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const prompt = `Create ${options.count} non-duplicate, source-grounded ${options.difficulty} ${options.type} questions for topic "${title}". Use only the supplied numbered source chunks. For MCQ return exactly 4 plausible options; for true_false return exactly ["True", "False"]. For other types use an empty options array. Include the correct/model answer, a short explanation, and the sourceChunk index. Return JSON matching {"questions":[{"question":"...","type":"${options.type}","difficulty":"${options.difficulty}","options":[],"answer":"...","explanation":"...","sourceChunk":0}]}. Source chunks: ${JSON.stringify(chunks.map((text, index) => ({ index, text: text.slice(0, 1600) })))}`
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: env.OPENAI_MODEL || 'gpt-4o-mini', temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Create accurate study questions. Return only valid JSON. Do not use facts outside the source.' }, { role: 'user', content: prompt }] }),
      })
      if (!response.ok) continue
      const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
      const parsed = questionsSchema.safeParse(JSON.parse(payload.choices?.[0]?.message?.content ?? '{}'))
      if (parsed.success) return parsed.data.questions
        .filter((item) => item.type === options.type && item.difficulty === options.difficulty)
        .filter((item) => item.type !== 'mcq' || item.options.length === 4 && item.options.some((choice) => normalizeAnswer(choice) === normalizeAnswer(item.answer)))
        .filter((item) => item.type !== 'true_false' || ['true', 'false'].includes(normalizeAnswer(item.answer)))
        .filter((item, index, all) => all.findIndex((candidate) => candidate.question.toLowerCase() === item.question.toLowerCase()) === index)
        .slice(0, options.count)
    } catch { /* Retry once on network or schema errors. */ }
  }
  return makeFallbackQuestions(chunks, options.type, options.difficulty, options.count)
}

export async function createStudyNote(userId: string, input: { title: string; subject: string; text?: string; file?: { filename: string; mimetype: string; buffer: Buffer } }) {
  if (!input.title.trim() || !input.subject.trim()) throw new ApiError(400, 'VALIDATION_ERROR', 'Topic and subject are required.')
  let content = input.text?.trim() ?? ''
  let chunks: string[] = []
  if (input.file) {
    if (input.file.buffer.length > 10 * 1024 * 1024) throw new ApiError(413, 'FILE_TOO_LARGE', 'Study files must be 10 MB or smaller.')
    const extracted = await extractStudyMaterial(input.file.filename, input.file.mimetype, input.file.buffer)
    content = [content, extracted.content].filter(Boolean).join('\n\n')
    chunks = extracted.chunks
  }
  if (!content) throw new ApiError(400, 'MATERIAL_REQUIRED', 'Paste notes or upload a study file.')
  if (content.trim().length < 20) throw new ApiError(422, 'MATERIAL_TOO_SHORT', 'Add at least 20 characters of study material so questions can be grounded in it.')
  if (content.length > 250_000) content = content.slice(0, 250_000)
  if (!chunks.length) chunks = content.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  const tomorrow = new Date()
  tomorrow.setUTCHours(0, 0, 0, 0)
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  const note = await Note.create({
    userId: fromPublicUserId(userId), title: input.title.trim(), subject: input.subject.trim(),
    icon: 'book', content, sourceChunks: chunks,
    ...(input.file ? { sourceFileName: input.file.filename, sourceMimeType: input.file.mimetype } : {}),
    nextReviewDate: tomorrow,
  })
  return serializeNote(note)
}

export async function generateQuiz(userId: string, noteId: string, options: { count: number; type: typeof questionTypes[number]; difficulty: typeof difficulties[number] }) {
  const note = await Note.findOne({ _id: fromPublicNoteId(noteId), userId: fromPublicUserId(userId) })
  if (!note) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Study topic not found.')
  const existing = (note.practiceQuestions ?? []).filter((item) => item.type === options.type && item.difficulty === options.difficulty && item.answer)
  const chosen = existing.slice(0, options.count)
  if (chosen.length < options.count) {
    const chunks = chunksFor(note)
    const generated = await generateWithOpenAI(note.title, chunks, { ...options, count: options.count - chosen.length })
    const known = new Set((note.practiceQuestions ?? []).map((item) => item.question.toLowerCase()))
    const additions = []
    for (const item of generated) {
      if (known.has(item.question.toLowerCase())) continue
      note.practiceQuestions.push({ id: `q_${randomBytes(8).toString('hex')}`, question: item.question, type: item.type, difficulty: item.difficulty, options: item.options, answer: item.answer, explanation: item.explanation, sourceChunk: item.sourceChunk, adopted: true, source: 'ai' })
      known.add(item.question.toLowerCase())
      additions.push(item)
    }
    if (additions.length < options.count - chosen.length) {
      const filler = makeFallbackQuestions(chunks, options.type, options.difficulty, options.count - chosen.length - additions.length, note.practiceQuestions.length)
      for (const item of filler) {
        if (known.has(item.question.toLowerCase())) continue
        note.practiceQuestions.push({ id: `q_${randomBytes(8).toString('hex')}`, ...item, adopted: true, source: 'ai' })
        known.add(item.question.toLowerCase())
      }
    }
    await note.save()
  }
  const result = note.practiceQuestions.filter((item) => item.type === options.type && item.difficulty === options.difficulty && item.answer).slice(0, options.count)
  return result.map((item) => ({ id: item.id, question: item.question, type: item.type, difficulty: item.difficulty, options: item.options ?? [], ...(item.sourceChunk != null ? { sourceChunk: item.sourceChunk } : {}) }))
}

function normalizeAnswer(value: string) { return value.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() }

export async function answerQuiz(userId: string, noteId: string, input: { questionId: string; answer: string; mode: 'text' | 'speech'; responseTimeMs?: number }) {
  const note = await Note.findOne({ _id: fromPublicNoteId(noteId), userId: fromPublicUserId(userId) })
  if (!note) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Study topic not found.')
  const question = note.practiceQuestions.find((item) => item.id === input.questionId)
  if (!question || !question.answer) throw new ApiError(404, 'QUESTION_NOT_FOUND', 'Question not found. Generate it again and retry.')

  let correctness: number, completeness: number, clarity: number, feedback: string, missingPoints: string[] = [], wrongPoints: string[] = [], suggestedImprovement: string
  const objective = ['mcq', 'true_false', 'fill_blank'].includes(question.type ?? '')
  if (objective) {
    const isCorrect = normalizeAnswer(input.answer) === normalizeAnswer(question.answer)
    correctness = completeness = isCorrect ? 100 : 0
    clarity = input.answer.trim() ? 100 : 0
    feedback = isCorrect ? 'Correct. You recalled the key answer.' : 'Not quite. Review the correct answer and try again later.'
    wrongPoints = isCorrect ? [] : [input.answer]
    suggestedImprovement = question.explanation || 'Review the source material, then explain the answer in your own words.'
  } else {
    try {
      const provider = createLLMProvider()
      const evaluated = await provider.evaluateFeynman({ sourceContent: `${note.content}\n\nQuestion: ${question.question}\nModel answer: ${question.answer}`, userExplanation: input.answer, topic: note.title })
      correctness = evaluated.correctness
      completeness = evaluated.completeness
      clarity = evaluated.clarity
      feedback = evaluated.feedback.improvementTip
      missingPoints = evaluated.feedback.missingConcepts
      wrongPoints = evaluated.misconceptions
      suggestedImprovement = evaluated.nextPrompt
    } catch {
      const expected = new Set(normalizeAnswer(question.answer).split(' ').filter((word) => word.length > 3))
      const actual = new Set(normalizeAnswer(input.answer).split(' '))
      const overlap = expected.size ? [...expected].filter((word) => actual.has(word)).length / expected.size : 0
      correctness = Math.round(overlap * 100)
      completeness = correctness
      clarity = Math.min(100, input.answer.trim().split(/\s+/).length * 3)
      feedback = 'Automatic scoring was used because the AI evaluator is unavailable.'
      missingPoints = [...expected].filter((word) => !actual.has(word)).slice(0, 8)
      suggestedImprovement = 'Compare your response with the model answer and add any missing ideas.'
    }
  }

  const responseFactor = input.responseTimeMs == null ? 100 : Math.max(0, Math.min(100, 100 - Math.max(0, input.responseTimeMs - 15_000) / 1_500))
  const retentionScore = calculateRetentionScore({ correctness, completeness, clarity, responseFactor }, question.difficulty ?? 'medium')
  const quality = retentionScoreToQuality(retentionScore)
  const user = await User.findById(fromPublicUserId(userId))
  const today = new Date(); today.setUTCHours(0, 0, 0, 0)
  const important = await ImportantDate.findOne({ userId: fromPublicUserId(userId), subject: note.subject, date: { $gte: today }, priority: { $in: ['high', 'medium'] } }).sort({ date: 1 })
  const review = calculateNextReview({ easinessFactor: note.easinessFactor, interval: note.interval, repetition: note.repetition }, quality, { studyMode: user?.calendarSettings?.studyMode ?? 'skill', examTargetDate: user?.calendarSettings?.examTargetDate, importantDateDeadline: important?.date }, new Date())
  const attempt = await QuizAttempt.create({ userId: fromPublicUserId(userId), noteId: note._id, questionId: question.id, question: question.question, answer: input.answer, mode: input.mode, questionType: question.type, difficulty: question.difficulty, correctness, completeness, clarity, retentionScore, feedback, missingPoints, wrongPoints, suggestedImprovement })
  await Note.updateOne({ _id: note._id }, { $set: { retentionHealth: retentionScore, nextReviewDate: review.nextReviewDate, easinessFactor: review.easinessFactor, interval: review.interval, repetition: review.repetition, lectorScore: retentionScore / 10, lastPracticed: today }, $inc: { practiceCount: 1 } })
  return { attemptId: attempt._id.toString(), retentionScore, correctness, completeness, clarity, feedback, missingPoints, wrongPoints, suggestedImprovement, modelAnswer: question.answer, explanation: question.explanation, nextReviewDate: review.nextReviewDate.toISOString().slice(0, 10) }
}

export async function listTopicAttempts(userId: string, noteId: string) {
  const note = await Note.findOne({ _id: fromPublicNoteId(noteId), userId: fromPublicUserId(userId) }).select('_id')
  if (!note) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Study topic not found.')
  const attempts = await QuizAttempt.find({ userId: fromPublicUserId(userId), noteId: note._id }).sort({ createdAt: -1 }).limit(100).lean()
  return attempts.map(({ _id, question, answer, questionType, difficulty, correctness, completeness, clarity, retentionScore, feedback, missingPoints, wrongPoints, suggestedImprovement, createdAt }) => ({ id: _id.toString(), question, answer, questionType, difficulty, correctness, completeness, clarity, retentionScore, feedback, missingPoints, wrongPoints, suggestedImprovement, createdAt }))
}
