import { api } from './client'
export interface RetentionPoint { at: string; score: number | null; rated: number; reason: string }
export interface RetentionHistory {
  current: { overall: number | null; rated: number; total: number }
  opening: RetentionPoint | null
  points: RetentionPoint[]
  change: number | null
  start: string | null
  end: string
  completedTests: number
  subjects: Array<{ name: string; score: number | null; rated: number; total: number; change: number | null }>
}
export function fetchRetentionHistory(range: string, subject: string): Promise<RetentionHistory> {
  const query = new URLSearchParams({ range }); if (subject) query.set('subject', subject)
  return api(`/analytics/retention?${query}`)
}
