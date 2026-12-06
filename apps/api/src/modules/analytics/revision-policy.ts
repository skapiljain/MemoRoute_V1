import { daysBetween } from '../../shared/utils/calendar-day.js'

export const SCHEDULING_POLICY_VERSION = 2

/** Deliberate product heuristics, rather than a prediction of memory decay. */
export function scoreInterval(score: number, previousBase?: number): number {
  if (score < 40) return 1
  if (score < 60) return 2
  if (score < 75) return 4
  if (score < 90) return previousBase == null ? 7 : Math.min(10, Math.max(7, Math.round(previousBase * 1.5)))
  return previousBase == null ? 14 : Math.min(30, Math.max(14, Math.round(previousBase * 2)))
}

export function frequencyInterval(base: number, retention: number, subject: number): number {
  const cap = retention < 40 ? 1 : retention < 60 ? 2 : retention < 75 ? 4 : retention < 90 ? 10 : 30
  const factor = subject < 50 ? .75 : subject < 70 ? .85 : subject < 85 ? .95 : 1
  return Math.max(1, Math.ceil(Math.min(base, cap) * factor))
}

export interface RevisionDeadline { date: string; subject?: string; kind: 'exam' | 'important' }

export function deadlineInterval(interval: number, referenceDay: string, deadlines: RevisionDeadline[]): number {
  return deadlines.reduce((gap, deadline) => {
    const remaining = daysBetween(referenceDay, deadline.date)
    if (remaining < 0) return gap
    return Math.min(gap, Math.max(1, Math.floor(remaining / (deadline.kind === 'exam' ? 3 : 2))))
  }, Math.max(1, interval))
}
