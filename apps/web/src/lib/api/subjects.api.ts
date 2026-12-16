import type { RetentionEstimate } from '../retention'
import type { NoteItem } from '../../context/NotesContext'
import type { StudyMaterial } from './notes.api'
import { api, authenticatedFetch, ApiError } from './client'

export interface SubjectSummary {
  name: string
  topicCount: number
  resourceCount: number
  retentionEstimate?: RetentionEstimate
  retentionScore: number | null
  ratedTopicCount: number
  dueTodayCount: number
}

export function fetchSubjects(): Promise<SubjectSummary[]> {
  return api<SubjectSummary[]>('/subjects')
}

export function deleteSubject(subject: string): Promise<{
  success: boolean
  deletedSubject: string
  deletedTopicCount: number
  deletedResourceCount: number
}> {
  return api(`/subjects/${encodeURIComponent(subject)}`, { method: 'DELETE' })
}

export function fetchSubjectTopics(subject: string): Promise<NoteItem[]> {
  return api<NoteItem[]>(`/subjects/${encodeURIComponent(subject)}/topics`)
}

export function fetchSubjectResources(subject: string): Promise<StudyMaterial[]> {
  return api<StudyMaterial[]>(`/subjects/${encodeURIComponent(subject)}/resources`)
}

export async function uploadSubjectResource(subject: string, file: File): Promise<StudyMaterial> {
  const formData = new FormData()
  formData.append('file', file, file.name)
  const response = await authenticatedFetch(`/subjects/${encodeURIComponent(subject)}/resources`, {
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

export async function deleteSubjectResource(
  subject: string,
  resourceId: string,
): Promise<{ success: boolean; deletedId: string }> {
  return api(`/subjects/${encodeURIComponent(subject)}/resources/${resourceId}`, { method: 'DELETE' })
}

export async function fetchSubjectResourceFile(
  subject: string,
  resourceId: string,
  disposition: 'inline' | 'attachment',
): Promise<{ blob: Blob; fileName: string }> {
  const path = `/subjects/${encodeURIComponent(subject)}/resources/${resourceId}/file?disposition=${disposition}`
  const response = await authenticatedFetch(path)
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const message = typeof data?.error?.message === 'string' ? data.error.message : 'Could not open this resource'
    const code = typeof data?.error?.code === 'string' ? data.error.code : 'API_ERROR'
    throw new ApiError(response.status, code, message)
  }
  const contentDisposition = response.headers.get('content-disposition') ?? ''
  const encodedName = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  let fileName = 'study-resource'
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName)
    } catch {
      fileName = encodedName
    }
  }
  return { blob: await response.blob(), fileName }
}

export function createSubject(name: string): Promise<SubjectSummary> { return api('/subjects', { method: 'POST', body: JSON.stringify({ name }) }) }
