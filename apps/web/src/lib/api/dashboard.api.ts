import { api } from './client'
import type { NoteItem, PracticeExplanation } from '../../context/NotesContext'

export interface DashboardSummary {
  avgLectorScore: number
  retentionAverage: number
  totalSessionsToday: number
  dueTodayCount: number
  recentExplanations: PracticeExplanation[]
}

export interface RetentionHealthItem {
  noteId: string
  title: string
  subject: string
  retentionHealth: number
  nextReviewDate?: string
}

export interface RetentionHealthResponse {
  average: number
  notes: RetentionHealthItem[]
}

export interface KnowledgeGraphNode {
  id: string
  kind: 'subject' | 'note' | 'concept'
  label: string
  subject: string
  noteId?: string
  retentionScore: number
  lastLectorScore?: number
  semanticAlignment?: number
  masteryState: 'weak' | 'learning' | 'strong' | 'overdue'
  practiceCount: number
  covered?: boolean
  misconceptions: string[]
  nextReviewDate?: string
  lastEvaluatedAt?: string
}

export interface KnowledgeGraphEdge {
  id: string
  from: string
  to: string
  subject: string
  kind: 'contains' | 'semantic_link'
  weight: number
}

export interface KnowledgeGraphSummary {
  totalNodes: number
  totalEdges: number
  subjectCount: number
  noteCount: number
  conceptCount: number
  strongCount: number
  learningCount: number
  weakCount: number
  overdueCount: number
  averageRetentionScore: number
}

export interface KnowledgeGraphResponse {
  summary: KnowledgeGraphSummary
  nodes: KnowledgeGraphNode[]
  edges: KnowledgeGraphEdge[]
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  return api<DashboardSummary>('/dashboard/summary')
}

export async function fetchDueTodayNotes(): Promise<NoteItem[]> {
  return api<NoteItem[]>('/dashboard/due-today')
}

export async function fetchRetentionHealth(): Promise<RetentionHealthResponse> {
  return api<RetentionHealthResponse>('/dashboard/retention-health')
}

export async function fetchKnowledgeGraph(subject?: string): Promise<KnowledgeGraphResponse> {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : ''
  return api<KnowledgeGraphResponse>(`/dashboard/knowledge-graph${query}`)
}

export async function recalculateNoteSchedule(noteId: string): Promise<NoteItem> {
  return api<NoteItem>(`/notes/${noteId}/recalculate`, { method: 'POST' })
}
