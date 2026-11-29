import { z } from 'zod'

export const knowledgeGraphQuerySchema = z.object({
  subject: z.string().trim().min(1).optional(),
})

export type KnowledgeGraphQuery = z.infer<typeof knowledgeGraphQuerySchema>

export interface RecentExplanationResponse {
  id: string
  noteId: string
  topic: string
  subject: string
  score: number
  correctness: number
  clarity: number
  completeness: number
  mode: 'voice' | 'text'
  timestamp: string
}

export interface DashboardSummaryResponse {
  avgLectorScore: number
  retentionAverage: number
  totalSessionsToday: number
  dueTodayCount: number
  recentExplanations: RecentExplanationResponse[]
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

export interface KnowledgeGraphNodeResponse {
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

export interface KnowledgeGraphEdgeResponse {
  id: string
  from: string
  to: string
  subject: string
  kind: 'contains' | 'semantic_link'
  weight: number
}

export interface KnowledgeGraphSummaryResponse {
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
  summary: KnowledgeGraphSummaryResponse
  nodes: KnowledgeGraphNodeResponse[]
  edges: KnowledgeGraphEdgeResponse[]
}
