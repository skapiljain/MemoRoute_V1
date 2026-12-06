import type { FeynmanEvaluationResponse } from './evaluations.api'
import type { NoteItem } from '../../context/NotesContext'
import { api, authenticatedFetch, ApiError } from './client'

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
  page?: number
  limit?: number
  subject?: string
  search?: string
  searchMode?: 'text' | 'semantic'
}): Promise<NoteItem[]> {
  const query = new URLSearchParams()
  if (params?.page) query.set('page', String(params.page))
  if (params?.limit) query.set('limit', String(params.limit))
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
  score?: number
  adopted: boolean
  source: 'ai' | 'user'
  lastAnsweredAt?: string
}

export interface SavedPracticeSession {
  sessionId: string
  questions: PracticeQuestion[]
  responses: Record<string, FeynmanEvaluationResponse>
}
export function fetchActivePracticeSession(noteId: string): Promise<SavedPracticeSession | null> {
  return api(`/notes/${noteId}/practice-session/active`)
}
export function preparePracticeSession(noteId: string, count: number): Promise<SavedPracticeSession> {
  return api(`/notes/${noteId}/practice-session`, { method: 'POST', body: JSON.stringify({ count }) })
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

export interface StudyMaterial {
  id: string
  title: string
  originalName: string
  mimeType: string
  fileSizeBytes: number
  hasOriginalFile: boolean
  contentLength: number
  isTruncated: boolean
  preview: string
  included: boolean
  extractionMethod: 'text' | 'docx' | 'pdf-text' | 'vision'
  createdAt: string
}

export async function listStudyMaterials(noteId: string): Promise<StudyMaterial[]> {
  return api<StudyMaterial[]>(`/notes/${noteId}/materials`)
}

export async function uploadStudyMaterial(noteId: string, file: File): Promise<StudyMaterial> {
  const formData = new FormData()
  formData.append('file', file, file.name)
  const response = await authenticatedFetch(`/notes/${noteId}/materials`, {
    method: 'POST',
    body: formData,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof data?.error?.message === 'string' ? data.error.message : 'Study material upload failed'
    const code = typeof data?.error?.code === 'string' ? data.error.code : 'API_ERROR'
    throw new ApiError(response.status, code, message)
  }
  return data as StudyMaterial
}

export async function updateStudyMaterial(
  noteId: string,
  resourceId: string,
  included: boolean,
): Promise<StudyMaterial> {
  return api<StudyMaterial>(`/notes/${noteId}/materials/${resourceId}`, {
    method: 'PATCH',
    body: JSON.stringify({ included }),
  })
}

export async function deleteStudyMaterial(
  noteId: string,
  resourceId: string,
): Promise<{ success: boolean; deletedId: string }> {
  return api<{ success: boolean; deletedId: string }>(`/notes/${noteId}/materials/${resourceId}`, {
    method: 'DELETE',
  })
}

export async function fetchAllNotes(): Promise<NoteItem[]> {
  const notes: NoteItem[] = []
  for (let page = 1; ; page++) {
    const batch = await fetchNotes({ page, limit: 100 })
    notes.push(...batch)
    if (batch.length < 100) return notes
  }
}
