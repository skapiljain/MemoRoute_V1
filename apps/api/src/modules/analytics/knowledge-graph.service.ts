import { createHash } from 'node:crypto'
import type { Types } from 'mongoose'
import { KnowledgeEdge } from '../../models/KnowledgeEdge.js'
import { KnowledgeNode, type MasteryState } from '../../models/KnowledgeNode.js'
import { Note, type NoteDocument } from '../../models/Note.js'
import type { SubConceptScore } from '../../shared/ports/llm-provider.js'
import { cosineSimilarity } from '../../shared/utils/cosine-similarity.js'
import { toPublicNoteId } from '../../shared/utils/note-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import type { EvaluationSourceUsed } from '../evaluations/evaluation-evidence.service.js'
import type {
  KnowledgeGraphEdgeResponse,
  KnowledgeGraphNodeResponse,
  KnowledgeGraphResponse,
} from './analytics.schemas.js'

const SEMANTIC_EDGE_THRESHOLD = 0.55

function startOfTodayUtc(referenceDate = new Date()): Date {
  return new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate()),
  )
}

function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  if (base) return base
  return createHash('sha256').update(value).digest('hex').slice(0, 12)
}

export function subjectNodeKey(subject: string): string {
  return `subject:${slugify(subject)}`
}

export function noteNodeKey(noteId: Types.ObjectId | string): string {
  const publicId = typeof noteId === 'string' && noteId.startsWith('note_')
    ? noteId
    : toPublicNoteId(noteId)
  return `note:${publicId}`
}

export function conceptNodeKey(noteId: Types.ObjectId | string, conceptName: string): string {
  const publicId = typeof noteId === 'string' && noteId.startsWith('note_')
    ? noteId
    : toPublicNoteId(noteId)
  return `concept:${publicId}:${slugify(conceptName)}`
}

function containsEdgeKey(fromKey: string, toKey: string): string {
  return `${fromKey}->${toKey}:contains`
}

function semanticEdgeKey(noteKeyA: string, noteKeyB: string): {
  edgeKey: string
  fromKey: string
  toKey: string
} {
  const [fromKey, toKey] = [noteKeyA, noteKeyB].sort()
  return {
    edgeKey: `${fromKey!}<->${toKey!}:semantic_link`,
    fromKey: fromKey!,
    toKey: toKey!,
  }
}

export function computeMasteryState(
  retentionScore: number,
  nextReviewDate?: Date | null,
  referenceDate = new Date(),
): MasteryState {
  if (nextReviewDate && nextReviewDate < startOfTodayUtc(referenceDate)) {
    return 'overdue'
  }
  if (retentionScore >= 80) return 'strong'
  if (retentionScore < 55) return 'weak'
  return 'learning'
}

async function upsertContainsEdge(
  userId: Types.ObjectId,
  fromKey: string,
  toKey: string,
  subject: string,
) {
  const edgeKey = containsEdgeKey(fromKey, toKey)
  await KnowledgeEdge.findOneAndUpdate(
    { userId, edgeKey },
    {
      $set: {
        fromKey,
        toKey,
        subject,
        kind: 'contains',
        weight: 1,
      },
      $setOnInsert: { userId, edgeKey },
    },
    { upsert: true, new: true },
  )
}

async function upsertSemanticEdge(
  userId: Types.ObjectId,
  noteKeyA: string,
  noteKeyB: string,
  subject: string,
  weight: number,
) {
  if (noteKeyA === noteKeyB) return
  const clamped = Number(Math.max(0, Math.min(1, weight)).toFixed(3))
  const { edgeKey, fromKey, toKey } = semanticEdgeKey(noteKeyA, noteKeyB)
  await KnowledgeEdge.findOneAndUpdate(
    { userId, edgeKey },
    {
      $set: {
        fromKey,
        toKey,
        subject,
        kind: 'semantic_link',
        weight: clamped,
      },
      $setOnInsert: { userId, edgeKey },
    },
    { upsert: true, new: true },
  )
}

export async function refreshSubjectNode(
  userId: Types.ObjectId,
  subject: string,
  referenceDate = new Date(),
): Promise<number> {
  const noteNodes = await KnowledgeNode.find({
    userId,
    subject,
    kind: 'note',
  })

  const key = subjectNodeKey(subject)

  if (noteNodes.length === 0) {
    await KnowledgeNode.deleteOne({ userId, nodeKey: key })
    await KnowledgeEdge.deleteMany({
      userId,
      $or: [{ fromKey: key }, { toKey: key }],
    })
    return 0
  }

  const avgRetention = Math.round(
    noteNodes.reduce((sum, node) => sum + node.retentionScore, 0) / noteNodes.length,
  )
  const totalPractices = noteNodes.reduce((sum, node) => sum + node.practiceCount, 0)
  const scoredNodes = noteNodes.filter((node) => typeof node.lastLectorScore === 'number')
  const avgLectorScore =
    scoredNodes.length > 0
      ? Number(
          (
            scoredNodes.reduce((sum, node) => sum + (node.lastLectorScore ?? 0), 0) /
            scoredNodes.length
          ).toFixed(1),
        )
      : undefined
  const latestEvaluatedAt = noteNodes
    .map((node) => node.lastEvaluatedAt)
    .filter((date): date is Date => Boolean(date))
    .sort((a, b) => b.getTime() - a.getTime())[0]

  const hasOverdue = noteNodes.some(
    (node) => computeMasteryState(node.retentionScore, node.nextReviewDate, referenceDate) === 'overdue',
  )
  const masteryState: MasteryState = hasOverdue
    ? 'overdue'
    : computeMasteryState(avgRetention, undefined, referenceDate)

  await KnowledgeNode.findOneAndUpdate(
    { userId, nodeKey: key },
    {
      $set: {
        kind: 'subject',
        label: subject,
        subject,
        retentionScore: avgRetention,
        ...(avgLectorScore != null ? { lastLectorScore: avgLectorScore } : {}),
        masteryState,
        practiceCount: totalPractices,
        misconceptions: [],
        ...(latestEvaluatedAt ? { lastEvaluatedAt: latestEvaluatedAt } : {}),
      },
      $setOnInsert: { userId, nodeKey: key },
    },
    { upsert: true, new: true },
  )

  return avgRetention
}

export async function syncNoteToKnowledgeGraph(
  note: NoteDocument,
  referenceDate = new Date(),
): Promise<void> {
  const nKey = noteNodeKey(note._id)
  const sKey = subjectNodeKey(note.subject)

  const existing = await KnowledgeNode.findOne({ userId: note.userId, nodeKey: nKey })
  const previousSubject = existing && existing.subject !== note.subject ? existing.subject : undefined

  if (previousSubject) {
    await KnowledgeEdge.deleteMany({
      userId: note.userId,
      $or: [
        { edgeKey: containsEdgeKey(subjectNodeKey(previousSubject), nKey) },
        { kind: 'semantic_link', $or: [{ fromKey: nKey }, { toKey: nKey }] },
      ],
    })
    await KnowledgeNode.updateMany(
      { userId: note.userId, noteId: note._id, kind: 'concept' },
      { $set: { subject: note.subject } },
    )
    await KnowledgeEdge.updateMany(
      { userId: note.userId, fromKey: nKey, kind: 'contains' },
      { $set: { subject: note.subject } },
    )
  }

  const masteryState = computeMasteryState(note.retentionHealth, note.nextReviewDate, referenceDate)

  await KnowledgeNode.findOneAndUpdate(
    { userId: note.userId, nodeKey: nKey },
    {
      $set: {
        kind: 'note',
        label: note.title,
        subject: note.subject,
        noteId: note._id,
        retentionScore: note.retentionHealth,
        ...(note.lectorScore != null ? { lastLectorScore: note.lectorScore } : {}),
        masteryState,
        practiceCount: note.practiceCount,
        ...(note.nextReviewDate ? { nextReviewDate: note.nextReviewDate } : {}),
        ...(note.lastPracticed ? { lastEvaluatedAt: note.lastPracticed } : {}),
      },
      $setOnInsert: {
        userId: note.userId,
        nodeKey: nKey,
        misconceptions: [],
      },
    },
    { upsert: true, new: true },
  )

  await upsertContainsEdge(note.userId, sKey, nKey, note.subject)
  await refreshSubjectNode(note.userId, note.subject, referenceDate)
  if (previousSubject) {
    await refreshSubjectNode(note.userId, previousSubject, referenceDate)
  }
}

export async function removeNoteFromKnowledgeGraph(
  userId: Types.ObjectId,
  noteId: Types.ObjectId,
  subject: string,
): Promise<void> {
  const nKey = noteNodeKey(noteId)
  const conceptNodes = await KnowledgeNode.find({ userId, noteId, kind: 'concept' })
  const keysToRemove = [nKey, ...conceptNodes.map((node) => node.nodeKey)]

  await KnowledgeNode.deleteMany({ userId, nodeKey: { $in: keysToRemove } })
  await KnowledgeEdge.deleteMany({
    userId,
    $or: [{ fromKey: { $in: keysToRemove } }, { toKey: { $in: keysToRemove } }],
  })
  await refreshSubjectNode(userId, subject)
}

export interface UpdateGraphAfterEvaluationInput {
  publicUserId: string
  note: NoteDocument
  lectorScore: number
  retentionHealth: number
  nextReviewDate: Date
  practiceCount: number
  subConcepts: SubConceptScore[]
  misconceptions: string[]
  sourcesUsed: EvaluationSourceUsed[]
  semanticAlignment?: number
  evaluatedAt?: Date
}

export interface GraphUpdateSummary {
  updatedNodesCount: number
  updatedEdgesCount: number
  noteRetentionScore: number
  subjectRetentionScore: number
  conceptNodesUpdated: number
  semanticLinksCount: number
}

export async function updateKnowledgeGraphAfterEvaluation(
  input: UpdateGraphAfterEvaluationInput,
): Promise<GraphUpdateSummary> {
  const userId = fromPublicUserId(input.publicUserId)
  const evaluatedAt = input.evaluatedAt ?? new Date()
  const nKey = noteNodeKey(input.note._id)
  const sKey = subjectNodeKey(input.note.subject)

  const noteMasteryState = computeMasteryState(
    input.retentionHealth,
    input.nextReviewDate,
    evaluatedAt,
  )

  await KnowledgeNode.findOneAndUpdate(
    { userId, nodeKey: nKey },
    {
      $set: {
        kind: 'note',
        label: input.note.title,
        subject: input.note.subject,
        noteId: input.note._id,
        retentionScore: input.retentionHealth,
        lastLectorScore: input.lectorScore,
        ...(input.semanticAlignment != null ? { semanticAlignment: input.semanticAlignment } : {}),
        masteryState: noteMasteryState,
        practiceCount: input.practiceCount,
        misconceptions: input.misconceptions,
        nextReviewDate: input.nextReviewDate,
        lastEvaluatedAt: evaluatedAt,
      },
      $setOnInsert: { userId, nodeKey: nKey },
    },
    { upsert: true, new: true },
  )

  await upsertContainsEdge(userId, sKey, nKey, input.note.subject)

  let conceptNodesUpdated = 0
  let updatedEdgesCount = 1

  for (const subConcept of input.subConcepts) {
    const cKey = conceptNodeKey(input.note._id, subConcept.name)
    const existingConcept = await KnowledgeNode.findOne({ userId, nodeKey: cKey })
    const blendedRetention = existingConcept
      ? Math.round(existingConcept.retentionScore * 0.4 + subConcept.score * 0.6)
      : Math.round(subConcept.score)
    const clampedRetention = Math.max(0, Math.min(100, blendedRetention))
    const conceptMasteryState = computeMasteryState(
      clampedRetention,
      input.nextReviewDate,
      evaluatedAt,
    )

    await KnowledgeNode.findOneAndUpdate(
      { userId, nodeKey: cKey },
      {
        $set: {
          kind: 'concept',
          label: subConcept.name,
          subject: input.note.subject,
          noteId: input.note._id,
          retentionScore: clampedRetention,
          lastLectorScore: Number((subConcept.score / 10).toFixed(1)),
          masteryState: conceptMasteryState,
          covered: subConcept.covered,
          practiceCount: (existingConcept?.practiceCount ?? 0) + 1,
          misconceptions: subConcept.covered ? [] : input.misconceptions,
          nextReviewDate: input.nextReviewDate,
          lastEvaluatedAt: evaluatedAt,
        },
        $setOnInsert: { userId, nodeKey: cKey },
      },
      { upsert: true, new: true },
    )

    await upsertContainsEdge(userId, nKey, cKey, input.note.subject)
    conceptNodesUpdated += 1
    updatedEdgesCount += 1
  }

  // Build semantic_link edges between notes in the same subject
  const linkedTargets = new Map<string, number>()

  for (const source of input.sourcesUsed) {
    if (source.scope === 'subject_note') {
      const otherKey = noteNodeKey(source.id)
      const weight = source.similarity ?? 0.5
      const existingWeight = linkedTargets.get(otherKey) ?? 0
      if (weight > existingWeight) {
        linkedTargets.set(otherKey, weight)
      }
    }
  }

  // Also check note-level embeddings within the same subject for semantic links
  const subjectNotes = await Note.find({
    userId,
    subject: input.note.subject,
  }).select('+embedding')

  const targetWithEmbedding = subjectNotes.find((item) => item._id.equals(input.note._id))
  if (targetWithEmbedding?.embedding?.length) {
    for (const otherNote of subjectNotes) {
      if (otherNote._id.equals(input.note._id) || !otherNote.embedding?.length) continue
      const sim = cosineSimilarity(targetWithEmbedding.embedding, otherNote.embedding)
      if (sim >= SEMANTIC_EDGE_THRESHOLD) {
        const otherKey = noteNodeKey(otherNote._id)
        const existingWeight = linkedTargets.get(otherKey) ?? 0
        if (sim > existingWeight) {
          linkedTargets.set(otherKey, sim)
        }
      }
    }
  }

  let semanticLinksCount = 0
  for (const [otherKey, weight] of linkedTargets.entries()) {
    await upsertSemanticEdge(userId, nKey, otherKey, input.note.subject, weight)
    semanticLinksCount += 1
    updatedEdgesCount += 1
  }

  const subjectRetentionScore = await refreshSubjectNode(userId, input.note.subject, evaluatedAt)

  return {
    updatedNodesCount: 2 + conceptNodesUpdated,
    updatedEdgesCount,
    noteRetentionScore: input.retentionHealth,
    subjectRetentionScore,
    conceptNodesUpdated,
    semanticLinksCount,
  }
}

export async function applyDecayToKnowledgeGraph(
  userId: Types.ObjectId,
  noteId: Types.ObjectId,
  subject: string,
  previousRetentionHealth: number,
  decayedRetentionHealth: number,
  nextReviewDate?: Date | null,
  referenceDate = new Date(),
): Promise<void> {
  const nKey = noteNodeKey(noteId)
  const delta = Math.max(0, previousRetentionHealth - decayedRetentionHealth)

  await KnowledgeNode.updateOne(
    { userId, nodeKey: nKey },
    {
      $set: {
        retentionScore: decayedRetentionHealth,
        masteryState: 'overdue',
        ...(nextReviewDate ? { nextReviewDate } : {}),
      },
    },
  )

  if (delta > 0 || nextReviewDate) {
    const concepts = await KnowledgeNode.find({ userId, noteId, kind: 'concept' })
    for (const concept of concepts) {
      const nextConceptScore = Math.max(0, concept.retentionScore - delta)
      await KnowledgeNode.updateOne(
        { _id: concept._id },
        {
          $set: {
            retentionScore: nextConceptScore,
            masteryState: 'overdue',
            ...(nextReviewDate ? { nextReviewDate } : {}),
          },
        },
      )
    }
  }

  await refreshSubjectNode(userId, subject, referenceDate)
}

export async function getUserKnowledgeGraph(
  publicUserId: string,
  options?: { subject?: string; referenceDate?: Date },
): Promise<KnowledgeGraphResponse> {
  const userId = fromPublicUserId(publicUserId)
  const referenceDate = options?.referenceDate ?? new Date()

  const noteFilter: Record<string, unknown> = { userId }
  if (options?.subject) {
    noteFilter.subject = options.subject
  }

  const notes = await Note.find(noteFilter)
  const existingNoteKeys = new Set(
    (
      await KnowledgeNode.find({
        userId,
        kind: 'note',
        ...(options?.subject ? { subject: options.subject } : {}),
      }).select('nodeKey')
    ).map((node) => node.nodeKey),
  )

  for (const note of notes) {
    if (!existingNoteKeys.has(noteNodeKey(note._id))) {
      await syncNoteToKnowledgeGraph(note, referenceDate)
    }
  }

  const graphFilter: Record<string, unknown> = { userId }
  if (options?.subject) {
    graphFilter.subject = options.subject
  }

  const [rawNodes, rawEdges] = await Promise.all([
    KnowledgeNode.find(graphFilter),
    KnowledgeEdge.find(graphFilter),
  ])

  const kindRank: Record<string, number> = { subject: 0, note: 1, concept: 2 }

  const nodes: KnowledgeGraphNodeResponse[] = rawNodes
    .map((node) => {
      const effectiveState =
        node.kind === 'subject'
          ? (node.masteryState as MasteryState)
          : computeMasteryState(node.retentionScore, node.nextReviewDate, referenceDate)

      return {
        id: node.nodeKey,
        kind: node.kind as KnowledgeGraphNodeResponse['kind'],
        label: node.label,
        subject: node.subject,
        ...(node.noteId ? { noteId: toPublicNoteId(node.noteId) } : {}),
        retentionScore: node.retentionScore,
        ...(node.lastLectorScore != null ? { lastLectorScore: node.lastLectorScore } : {}),
        ...(node.semanticAlignment != null ? { semanticAlignment: node.semanticAlignment } : {}),
        masteryState: effectiveState,
        practiceCount: node.practiceCount,
        ...(node.covered != null ? { covered: node.covered } : {}),
        misconceptions: node.misconceptions ?? [],
        ...(node.nextReviewDate ? { nextReviewDate: node.nextReviewDate.toISOString().slice(0, 10) } : {}),
        ...(node.lastEvaluatedAt ? { lastEvaluatedAt: node.lastEvaluatedAt.toISOString() } : {}),
      }
    })
    .sort((a, b) => (kindRank[a.kind] ?? 3) - (kindRank[b.kind] ?? 3) || a.label.localeCompare(b.label))

  const edges: KnowledgeGraphEdgeResponse[] = rawEdges.map((edge) => ({
    id: edge.edgeKey,
    from: edge.fromKey,
    to: edge.toKey,
    subject: edge.subject,
    kind: edge.kind as KnowledgeGraphEdgeResponse['kind'],
    weight: edge.weight,
  }))

  const noteAndConceptNodes = nodes.filter((node) => node.kind !== 'subject')
  const averageRetentionScore =
    noteAndConceptNodes.length > 0
      ? Math.round(
          noteAndConceptNodes.reduce((sum, node) => sum + node.retentionScore, 0) /
            noteAndConceptNodes.length,
        )
      : 0

  return {
    summary: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      subjectCount: nodes.filter((node) => node.kind === 'subject').length,
      noteCount: nodes.filter((node) => node.kind === 'note').length,
      conceptCount: nodes.filter((node) => node.kind === 'concept').length,
      strongCount: noteAndConceptNodes.filter((node) => node.masteryState === 'strong').length,
      learningCount: noteAndConceptNodes.filter((node) => node.masteryState === 'learning').length,
      weakCount: noteAndConceptNodes.filter((node) => node.masteryState === 'weak').length,
      overdueCount: noteAndConceptNodes.filter((node) => node.masteryState === 'overdue').length,
      averageRetentionScore,
    },
    nodes,
    edges,
  }
}
