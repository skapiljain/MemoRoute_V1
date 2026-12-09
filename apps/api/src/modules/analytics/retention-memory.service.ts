import { Evaluation } from '../../models/Evaluation.js'
import { computeRetentionHealth } from './spaced-repetition.service.js'
import { scoreInterval } from './revision-policy.js'
import { Note, type NoteDocument } from '../../models/Note.js'
import { RetentionMemoryEvent } from '../../models/RetentionMemoryEvent.js'
import { estimateMemory, estimateResult, initialMemory, RETENTION_MODEL_VERSION, type MemoryAnchor } from './retention-estimate.js'
import type { RetentionForecastPoint } from './analytics.schemas.js'

async function insertEvent(note: Pick<NoteDocument, '_id' | 'userId' | 'subject' | 'title'>, eventKey: string, kind: 'baseline' | 'review' | 'move' | 'delete', at: Date, state: MemoryAnchor) {
  await RetentionMemoryEvent.init()
  try {
    await RetentionMemoryEvent.updateOne({ userId: note.userId, eventKey }, { $setOnInsert: {
      noteId: note._id, subject: note.subject, title: note.title, kind, at, state,
    } }, { upsert: true })
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error
  }
  return RetentionMemoryEvent.findOne({ userId: note.userId, eventKey }).orFail()
}

/** Retried finalization uses the immutable event's original anchor, never the retry time. */
export async function recordMemoryReview(note: NoteDocument, reviewKey: string, at: Date, options: { sessionId?: string; score?: number; halfLifeDays?: number } = {}) {
  const event = await insertEvent(note, `review:${reviewKey}`, 'review', at, {
    ...initialMemory(note, at), anchorAt: at, score: options.score ?? note.retentionHealth, halfLifeDays: options.halfLifeDays ?? initialMemory(note, at).halfLifeDays, source: 'test', modelVersion: RETENTION_MODEL_VERSION,
  })
  await Note.updateOne({ _id: note._id, userId: note.userId,
    ...(options.sessionId ? { lastCompletedSessionId: options.sessionId } : {
      ...(options.score !== undefined ? { lastCompletedSessionId: { $exists: false }, retentionHealth: options.score } : {}),
      $or: [{ memoryState: { $exists: false } }, { 'memoryState.anchorAt': { $lte: event.state.anchorAt } },
        ...(options.score !== undefined ? [{ 'memoryState.source': 'legacy-baseline' }] : [])],
    }),
  }, { $set: { memoryState: { score: event.state.score, anchorAt: event.state.anchorAt, halfLifeDays: event.state.halfLifeDays, source: event.state.source, modelVersion: event.state.modelVersion } } })
}

/** Idempotent baseline migration and event membership reconciliation; never changes grades/dates. */
export async function syncMemoryMembership(userId: string, at = new Date()) {
  const [notes, events] = await Promise.all([
    Note.find({ userId }), RetentionMemoryEvent.find({ userId }).sort({ at: 1, _id: 1 }),
  ])
  const latest = new Map(events.map(e => [e.noteId.toString(), e]))
  for (const note of notes) {
    let previous = latest.get(note.id)
    if (note.practiceCount <= 0) {
      if (previous && previous.kind !== 'delete') await insertEvent(note, `unrated:${note.id}:${note.updatedAt.toISOString()}`, 'delete', at, previous.state)
      continue
    }
    if (!note.memoryState) {
      // An interrupted migration reuses its first baseline, including its exact activation time.
      let state = initialMemory(note, at)
      if (!note.reviewCompletedAt) {
        const last = await Evaluation.findOne({ userId, noteId: note._id, sessionId: { $exists: false } }).sort({ createdAt: -1 })
        if (last) {
          const score = computeRetentionHealth(last.correctness, last.clarity, last.completeness)
          state = { ...state, score, anchorAt: last.createdAt, halfLifeDays: scoreInterval(score) }
        }
      }
      const recovered = previous?.kind === 'review' && previous.eventKey === `review:${note.lastCompletedSessionId}` ? previous : null
      const event = recovered ?? await insertEvent(note, `baseline:${note.id}`, 'baseline', at, state)
      await Note.updateOne({ _id: note._id, memoryState: { $exists: false } }, { $set: { memoryState: { score: event.state.score, anchorAt: event.state.anchorAt, halfLifeDays: event.state.halfLifeDays, source: event.state.source, modelVersion: event.state.modelVersion } } })
      note.memoryState = { score: event.state.score, anchorAt: event.state.anchorAt, halfLifeDays: event.state.halfLifeDays, source: event.state.source, modelVersion: event.state.modelVersion }
      previous ??= event
    }
    if (!previous || previous.kind === 'delete' || previous.subject !== note.subject || previous.title !== note.title) {
      await insertEvent(note, `membership:${note.id}:${note.updatedAt.toISOString()}`, 'move', at, note.memoryState!)
    }
  }
  const ids = new Set(notes.map(n => n.id))
  for (const event of latest.values()) {
    if (!ids.has(event.noteId.toString()) && event.kind !== 'delete') {
      await insertEvent({ _id: event.noteId, userId: event.userId, subject: event.subject, title: event.title }, `delete:${event.noteId}`, 'delete', at, event.state)
    }
  }
}

export async function estimatedHistory(userId: string, start: Date | undefined, now: Date, subject?: string) {
  const events = await RetentionMemoryEvent.find({ userId, at: { $lte: now } }).sort({ at: 1, _id: 1 })
  const beginning = events[0]?.at
  if (!beginning) return { estimatedPoints: [], estimatedChange: null, estimatedFrom: null, subjectChanges: {} as Record<string, number | null> }
  const from = new Date(Math.max(start?.getTime() ?? beginning.getTime(), beginning.getTime()))
  const times = new Set<number>([from.getTime(), now.getTime()])
  for (let i = 1; i < 600; i++) times.add(from.getTime() + (now.getTime() - from.getTime()) * i / 600)
  for (const event of events) if (event.at >= from) times.add(event.at.getTime())
  const active = new Map<string, typeof events[number]>()
  const points: Array<{ at: string; score: number | null; rated: number; reason: string; kind: string }> = []
  const firstSubjectScores = new Map<string, number>()
  let lastSubjectScores = new Map<string, number>()
  const point = (at: Date, reason: string, kind: string) => {
    const groups = new Map<string, { sum: number; count: number }>()
    let sum = 0
    for (const event of active.values()) {
      const score = estimateMemory(event.state, at)
      const group = groups.get(event.subject) ?? { sum: 0, count: 0 }
      group.sum += score; group.count++; sum += score
      groups.set(event.subject, group)
    }
    lastSubjectScores = new Map([...groups].map(([name, g]) => [name, estimateResult(g.sum / g.count, at).score!]))
    for (const [name, score] of lastSubjectScores) if (!firstSubjectScores.has(name)) firstSubjectScores.set(name, score)
    const selected = subject ? groups.get(subject) : { sum, count: active.size }
    const score = selected?.count ? selected.sum / selected.count : null
    return { at: at.toISOString(), score: estimateResult(score, at).score, rated: selected?.count ?? 0, reason, kind }
  }
  let index = 0
  for (const time of [...times].sort((a, b) => a - b)) {
    const at = new Date(time)
    while (index < events.length && events[index]!.at.getTime() <= time) {
      const event = events[index++]!
      const affectsSelection = !subject || event.subject === subject || active.get(event.noteId.toString())?.subject === subject
      // Event boundaries are exact and have both left/right values; never smooth a test reset.
      if (event.at >= from) points.push(point(event.at, 'Before change', 'decay'))
      if (event.kind === 'delete') active.delete(event.noteId.toString())
      else active.set(event.noteId.toString(), event)
      if (event.at >= from) points.push(point(event.at, !affectsSelection ? 'Time-based estimate' : event.kind === 'review' ? `Completed test: ${event.title}` : event.kind === 'baseline' ? 'Legacy model baseline' : 'Topic updated', affectsSelection ? event.kind : 'decay'))
    }
    points.push(point(at, 'Estimated forgetting since last test', 'decay'))
  }
  const first = points.find(p => p.score !== null)?.score
  const last = points.at(-1)?.score
  return { subjectChanges: Object.fromEntries([...firstSubjectScores].map(([name, first]) => [name, lastSubjectScores.has(name) ? Math.round((lastSubjectScores.get(name)! - first) * 100) / 100 : null])), estimatedPoints: points, estimatedChange: first != null && last != null ? Math.round((last - first) * 100) / 100 : null, estimatedFrom: beginning.toISOString() }
}

/** Future-only projection from current anchors, assuming no additional completed reviews. */
export async function forecastHistory(userId: string, now: Date, subject?: string): Promise<RetentionForecastPoint[]> {
  const notes = await Note.find({ userId, ...(subject ? { subject } : {}), practiceCount: { $gt: 0 } })
  // Freeze unknown legacy baselines at now; never re-anchor them at each forecast sample.
  const anchors = notes.map(note => note.memoryState ?? initialMemory(note, now))
  if (!anchors.length) return []
  return Array.from({ length: 169 }, (_, hour) => {
    const at = new Date(now.getTime() + hour * 3_600_000)
    const score = anchors.reduce((sum, anchor) => sum + estimateMemory(anchor, at), 0) / anchors.length
    return { at: at.toISOString(), score: estimateResult(score, at).score!, rated: anchors.length, kind: 'forecast', reason: 'Forecast assuming no more revisions' }
  })
}
