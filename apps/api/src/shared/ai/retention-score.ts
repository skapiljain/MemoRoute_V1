export const RETENTION_WEIGHTS = {
  correctness: 0.6,
  completeness: 0.25,
  clarity: 0.1,
  responseFactor: 0.05,
} as const

export type RubricScores = {
  correctness: number
  completeness: number
  clarity: number
  responseFactor?: number
}

export function calculateRetentionScore(scores: RubricScores, difficulty: 'easy' | 'medium' | 'hard'): number {
  const responseFactor = scores.responseFactor ?? 100
  const raw = scores.correctness * RETENTION_WEIGHTS.correctness
    + scores.completeness * RETENTION_WEIGHTS.completeness
    + scores.clarity * RETENTION_WEIGHTS.clarity
    + responseFactor * RETENTION_WEIGHTS.responseFactor
  const difficultyWeight = difficulty === 'hard' ? 1.05 : difficulty === 'easy' ? 0.95 : 1
  return Math.max(0, Math.min(100, Math.round(raw * difficultyWeight)))
}

export function retentionScoreToQuality(score: number): number {
  if (score < 40) return 1
  if (score < 60) return 2
  if (score < 80) return 3
  if (score < 90) return 4
  return 5
}
