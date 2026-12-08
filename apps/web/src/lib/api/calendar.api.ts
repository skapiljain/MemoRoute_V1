import type { RetentionEstimate } from '../retention'
import type { ImportantDateItem, StudyModeType } from '../../context/NotesContext'
import { api } from './client'

export interface CalendarSettings {
  timeZone?: string
  timeZoneConfigured?: boolean
  studyMode: StudyModeType
  examTargetDate?: string
  examTitle?: string
}

export async function fetchCalendarSettings(): Promise<CalendarSettings> {
  return api<CalendarSettings>('/calendar/settings')
}

export async function updateCalendarSettings(
  settings: Partial<CalendarSettings>,
): Promise<CalendarSettings> {
  return api<CalendarSettings>('/calendar/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  })
}

export async function fetchImportantDates(params?: {
  from?: string
  to?: string
}): Promise<ImportantDateItem[]> {
  const query = new URLSearchParams()
  if (params?.from) query.set('from', params.from)
  if (params?.to) query.set('to', params.to)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  return api<ImportantDateItem[]>(`/calendar/important-dates${suffix}`)
}

export type CreateImportantDateInput = Omit<ImportantDateItem, 'id'>

export async function createImportantDate(
  input: CreateImportantDateInput,
): Promise<ImportantDateItem> {
  return api<ImportantDateItem>('/calendar/important-dates', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function deleteImportantDate(
  id: string,
): Promise<{ success: boolean; deletedId: string }> {
  return api<{ success: boolean; deletedId: string }>(`/calendar/important-dates/${id}`, {
    method: 'DELETE',
  })
}

export interface RevisionOccurrence {
  id: string
  noteId: string
  title: string
  subject: string
  date: string
  state: 'scheduled' | 'tentative' | 'overdue' | 'completed'
  initialAssessment: boolean
  retentionEstimate?: RetentionEstimate
  retentionScore: number | null
  explanation: string
  sourceSessionId?: string
  deadline?: string
  canPractice: boolean
}
export interface RevisionCalendar {
  today: string
  timeZone: string
  from: string
  to: string
  forecastThrough: string
  subjects: string[]
  subjectScores: Record<string, number | null>
  events: RevisionOccurrence[]
  backlog: RevisionOccurrence[]
}
export function fetchRevisions(from: string, to: string, subject?: string): Promise<RevisionCalendar> {
  const query = new URLSearchParams({ from, to })
  if (subject) query.set('subject', subject)
  return api(`/calendar/revisions?${query}`)
}
