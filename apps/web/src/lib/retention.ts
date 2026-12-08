export interface RetentionEstimate {
  score: number | null
  asOf: string
  modelVersion: string
}
export function retentionLabel(score: number | null): string {
  return score == null ? 'Not rated' : `${Math.round(score)}%`
}
export function topicRetention(topic: { practiceCount: number; retentionHealth: number; retentionEstimate?: RetentionEstimate }): number | null {
  return topic.retentionEstimate ? topic.retentionEstimate.score : topic.practiceCount > 0 ? topic.retentionHealth : null
}
export function averageRetention(topics: Parameters<typeof topicRetention>[0][]): number | null {
  const scores = topics.map(topicRetention).filter((s): s is number => s !== null)
  return scores.length ? scores.reduce((sum, s) => sum + s, 0) / scores.length : null
}
