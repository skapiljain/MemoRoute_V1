import { describe, expect, it } from 'vitest'
import { calculateRetentionScore, retentionScoreToQuality, RETENTION_WEIGHTS } from '../src/shared/ai/retention-score.js'

describe('quiz retention scoring', () => {
  it('keeps the score weights in a single tuneable configuration', () => {
    expect(Object.values(RETENTION_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(1)
    expect(calculateRetentionScore({ correctness: 80, completeness: 80, clarity: 80 }, 'medium')).toBe(81)
  })

  it('rewards hard questions and maps low scores to a failing review grade', () => {
    const scores = { correctness: 80, completeness: 80, clarity: 80, responseFactor: 100 }
    expect(calculateRetentionScore(scores, 'hard')).toBeGreaterThan(calculateRetentionScore(scores, 'easy'))
    expect(retentionScoreToQuality(39)).toBe(1)
    expect(retentionScoreToQuality(55)).toBe(2)
    expect(retentionScoreToQuality(70)).toBe(3)
    expect(retentionScoreToQuality(85)).toBe(4)
  })
})
