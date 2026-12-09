import { scoreInterval } from './revision-policy.js'

export const RETENTION_MODEL_VERSION = 'half-life-v1' as const
export interface MemoryAnchor {
  score: number
  anchorAt: Date
  halfLifeDays: number
  source: string
  modelVersion: string
}
export interface RetentionEstimate {
  score: number | null
  asOf: string
  modelVersion: typeof RETENTION_MODEL_VERSION
}
export interface MemoryTopic {
  practiceCount: number
  retentionHealth: number
  baseIntervalDays?: number | null
  reviewCompletedAt?: Date | null
  lastPracticed?: Date | null
  memoryState?: MemoryAnchor | null
}

/** A versioned product estimate, not a calibrated probability of human recall. */
export function estimateMemory(anchor: MemoryAnchor, at: Date): number {
  const elapsed = Math.max(0, (at.getTime() - anchor.anchorAt.getTime()) / 86_400_000)
  return Math.max(0, Math.min(100, anchor.score)) * 2 ** (-elapsed / Math.max(1, anchor.halfLifeDays))
}
export function initialMemory(topic: MemoryTopic, at: Date): MemoryAnchor {
  const knownReview = topic.reviewCompletedAt
  return {
    score: topic.retentionHealth,
    anchorAt: knownReview ?? at,
    halfLifeDays: Math.max(1, topic.baseIntervalDays ?? scoreInterval(topic.retentionHealth)),
    source: 'legacy-baseline', modelVersion: RETENTION_MODEL_VERSION,
  }
}
export function rawEstimate(topic: MemoryTopic, at: Date): number | null {
  return topic.practiceCount > 0 ? estimateMemory(topic.memoryState ?? initialMemory(topic, at), at) : null
}
export function estimateResult(score: number | null, at: Date): RetentionEstimate {
  return { score: score == null ? null : Math.round(score * 100) / 100, asOf: at.toISOString(), modelVersion: RETENTION_MODEL_VERSION }
}
export function estimateTopic(topic: MemoryTopic, at = new Date()): RetentionEstimate {
  return estimateResult(rawEstimate(topic, at), at)
}
export function estimateTopics(topics: MemoryTopic[], at = new Date()): RetentionEstimate {
  const scores = topics.map(t => rawEstimate(t, at)).filter((s): s is number => s !== null)
  return estimateResult(scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null, at)
}
