import { syncMemoryMembership, estimatedHistory, forecastHistory } from './retention-memory.service.js'
import type { RetentionRevisionPoint } from './analytics.schemas.js'
import { estimateTopics } from './retention-estimate.js'
import { randomUUID } from 'node:crypto'
import { Note } from '../../models/Note.js'
import { User } from '../../models/User.js'
import { Subject } from '../../models/Subject.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { RetentionSnapshot } from '../../models/RetentionSnapshot.js'

export async function retentionState(userId: string, now = new Date()) {
  const notes = await Note.find({ userId })
  const subjects = await Subject.find({ userId })
  const names = new Set([...subjects.map(s => s.name), ...notes.map(n => n.subject)])
  const score = (items: typeof notes) => {
    const rated = items.filter(n => n.practiceCount > 0)
    return rated.length ? Math.round(rated.reduce((sum, n) => sum + n.retentionHealth, 0) / rated.length) : null
  }
  return { retentionEstimate: estimateTopics(notes, now), overall: score(notes), rated: notes.filter(n => n.practiceCount > 0).length, total: notes.length,
    subjects: [...names].sort().map(name => { const items = notes.filter(n => n.subject === name); return { name, retentionEstimate: estimateTopics(items, now), score: score(items), rated: items.filter(n => n.practiceCount > 0).length, total: items.length } }) }
}
export async function recordRetention(userId: string, reason: string, eventKey: string = randomUUID(), at = new Date()) {
  await syncMemoryMembership(userId, at)
  if (await RetentionSnapshot.exists({ userId, eventKey })) return
  const state = await retentionState(userId, at)
  try { await RetentionSnapshot.updateOne({ userId, eventKey }, { $setOnInsert: { ...state, at, reason } }, { upsert: true }) } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error
  }
}
export async function ensureRetentionBaseline(userId: string) { await recordRetention(userId, 'Baseline', 'baseline') }

export async function initializeAnalytics() {
  for await (const user of User.find().cursor()) {
    const names = new Set([...(await Note.distinct('subject', { userId: user._id })), ...(await StudyMaterial.distinct('subject', { userId: user._id }))])
    for (const name of names) await Subject.updateOne({ userId: user._id, name }, { $setOnInsert: { name } }, { upsert: true })
    await ensureRetentionBaseline(user.id)
  }
}
export async function getRetentionHistory(userId: string, range: string, subject?: string, now = new Date()) {
  const start = range === 'all' ? undefined : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - Number(range) + 1))
  const filter = { userId, at: { ...(start ? { $gte: start } : {}), $lte: now } }
  const [current, records, opening, projected, forecastPoints] = await Promise.all([
    retentionState(userId, now), RetentionSnapshot.find(filter).sort({ at: 1, _id: 1 }),
    start ? RetentionSnapshot.findOne({ userId, at: { $lt: start } }).sort({ at: -1, _id: -1 }) : null,
    estimatedHistory(userId, start, now, subject),
    forecastHistory(userId, now, subject),
  ])
  const point = (row: NonNullable<typeof opening>) => {
    const selected = subject ? row.subjects.find(s => s.name === subject) : null
    return { at: row.at.toISOString(), score: subject ? selected?.score ?? null : row.overall ?? null, rated: subject ? selected?.rated ?? 0 : row.rated ?? 0, reason: row.reason }
  }
  const openingPoint = opening ? point(opening) : null
  const points = records.map(point)
  const first = openingPoint ?? points[0]
  const last = points.at(-1) ?? openingPoint
  const change = first?.score != null && last?.score != null && (openingPoint ? points.length > 0 : points.length > 1) ? last.score - first.score : null
  // Reuse the selected aggregate at the exact post-review boundary, without changing raw history.
  const revisionPoints: RetentionRevisionPoint[] = projected.estimatedPoints.filter(p => p.kind === 'review' && p.score !== null)
    .map(p => ({ ...p, score: p.score!, kind: 'review', reason: `Retention at revision · ${p.reason}` }))
  return { ...projected, revisionPoints, forecastPoints, retentionEstimate: subject ? current.subjects.find(s => s.name === subject)?.retentionEstimate ?? estimateTopics([], now) : current.retentionEstimate, current, opening: openingPoint, points, change, start: start?.toISOString() ?? null, end: now.toISOString(),
    completedTests: records.filter(r => r.reason === 'Completed test').length,
    subjects: current.subjects.map(s => {
      const initial = opening?.subjects.find(v => v.name === s.name) ?? records[0]?.subjects.find(v => v.name === s.name)
      return { ...s, estimatedChange: projected.subjectChanges[s.name] ?? null, change: initial?.score != null && s.score != null && (opening ? records.length > 0 : records.length > 1) ? s.score - initial.score : null }
    }) }
}
