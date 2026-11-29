import type { NoteItem } from '../../context/NotesContext'
import { api, uploadWithProgress } from './client'

export type CreateNoteInput = Omit<
  NoteItem,
  'id' | 'createdAt' | 'updatedAt' | 'practiceCount' | 'retentionHealth'
>

export type UpdateNoteInput = Partial<
  Pick<
    NoteItem,
    | 'title'
    | 'subject'
    | 'icon'
    | 'content'
    | 'lectorScore'
    | 'practiceCount'
    | 'lastPracticed'
    | 'retentionHealth'
    | 'nextReviewDate'
  >
>

export async function fetchNotes(params?: {
  subject?: string
  search?: string
  searchMode?: 'text' | 'semantic'
}): Promise<NoteItem[]> {
  const query = new URLSearchParams()
  if (params?.subject) query.set('subject', params.subject)
  if (params?.search) query.set('search', params.search)
  if (params?.searchMode) query.set('searchMode', params.searchMode)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  return api<NoteItem[]>(`/notes${suffix}`)
}

export async function reindexNoteEmbeddings(): Promise<{ success: boolean; updated: number }> {
  return api<{ success: boolean; updated: number }>('/notes/reindex-embeddings', {
    method: 'POST',
  })
}

export type PracticeQuestion = {
  id: string
  question: string
  type?: 'mcq' | 'true_false' | 'fill_blank' | 'short_answer' | 'long_answer' | 'flashcard'
  difficulty?: 'easy' | 'medium' | 'hard'
  options?: string[]
  answer?: string
  explanation?: string
  sourceChunk?: number
  score?: number
  adopted: boolean
  source: 'ai' | 'user'
  lastAnsweredAt?: string
}

export async function uploadStudyMaterial(input: { title: string; subject: string; text?: string; file?: File }, onProgress: (percent: number) => void = () => {}): Promise<NoteItem> {
  const form = new FormData()
  form.append('title', input.title)
  form.append('subject', input.subject)
  if (input.text) form.append('text', input.text)
  if (input.file) form.append('file', input.file)
  return uploadWithProgress<NoteItem>('/study/materials', form, onProgress)
}

export type GeneratedQuizQuestion = Omit<PracticeQuestion, 'answer' | 'explanation'> & { type: NonNullable<PracticeQuestion['type']>; difficulty: NonNullable<PracticeQuestion['difficulty']>; options: string[] }

export async function generateQuiz(noteId: string, input: { count: number; type: NonNullable<PracticeQuestion['type']>; difficulty: NonNullable<PracticeQuestion['difficulty']> }): Promise<GeneratedQuizQuestion[]> {
  return api<GeneratedQuizQuestion[]>(`/study/${noteId}/questions`, { method: 'POST', body: JSON.stringify(input) })
}

export interface QuizAnswerResult {
  attemptId: string
  retentionScore: number
  correctness: number
  completeness: number
  clarity: number
  feedback: string
  missingPoints: string[]
  wrongPoints: string[]
  suggestedImprovement: string
  modelAnswer: string
  explanation: string
  nextReviewDate: string
}

export async function submitQuizAnswer(noteId: string, input: { questionId: string; answer: string; mode: 'text' | 'speech'; responseTimeMs?: number }): Promise<QuizAnswerResult> {
  return api<QuizAnswerResult>(`/study/${noteId}/answer`, { method: 'POST', body: JSON.stringify(input) })
}

export interface TopicAttempt {
  id: string
  question: string
  answer: string
  questionType: string
  difficulty: string
  correctness: number
  completeness: number
  clarity: number
  retentionScore: number
  feedback: string
  createdAt: string
}

export async function fetchTopicAttempts(noteId: string): Promise<TopicAttempt[]> {
  return api<TopicAttempt[]>(`/study/${noteId}/attempts`)
}

export async function generatePracticeQuestions(
  noteId: string,
  options?: { count?: number; append?: boolean },
): Promise<NoteItem> {
  return api<NoteItem>(`/notes/${noteId}/practice-questions/generate`, {
    method: 'POST',
    body: JSON.stringify({
      count: options?.count ?? 4,
      append: options?.append ?? false,
    }),
  })
}

export async function addPracticeQuestion(
  noteId: string,
  question: string,
): Promise<NoteItem> {
  return api<NoteItem>(`/notes/${noteId}/practice-questions`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
}

export async function updatePracticeQuestion(
  noteId: string,
  questionId: string,
  updates: { adopted?: boolean; score?: number },
): Promise<NoteItem> {
  return api<NoteItem>(`/notes/${noteId}/practice-questions/${questionId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  })
}

export async function createNote(input: CreateNoteInput): Promise<NoteItem> {
  return api<NoteItem>('/notes', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateNote(id: string, input: UpdateNoteInput): Promise<NoteItem> {
  return api<NoteItem>(`/notes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export async function deleteNote(id: string): Promise<{ success: boolean; deletedId: string }> {
  return api<{ success: boolean; deletedId: string }>(`/notes/${id}`, {
    method: 'DELETE',
  })
}
