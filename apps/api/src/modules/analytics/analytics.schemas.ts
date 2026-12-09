import type { RetentionEstimate } from './retention-estimate.js'

export interface RetentionHistoryPoint {
  at: string
  score: number | null
  rated: number
  reason: string
  kind?: string
}

export interface RetentionRevisionPoint extends RetentionHistoryPoint {
  score: number
  kind: 'review'
}

export interface RetentionForecastPoint extends RetentionHistoryPoint {
  score: number
  kind: 'forecast'
}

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
  retentionEstimate: RetentionEstimate
  totalSessionsToday: number
  dueTodayCount: number
  recentExplanations: RecentExplanationResponse[]
}

export interface RetentionHealthItem {
  noteId: string
  title: string
  subject: string
  retentionHealth: number
  retentionEstimate: RetentionEstimate
  nextReviewDate?: string
}

export interface RetentionHealthResponse {
  average: number
  retentionEstimate: RetentionEstimate
  notes: RetentionHealthItem[]
}
