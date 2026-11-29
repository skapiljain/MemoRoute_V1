import { createHash } from 'node:crypto'
import type { Types } from 'mongoose'
import { Note, type NoteDocument } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { embedTexts, hasOpenAiEmbeddingConfig } from '../../shared/ai/embedding.service.js'
import { cosineSimilarity } from '../../shared/utils/cosine-similarity.js'
import { toPublicNoteId } from '../../shared/utils/note-id.js'
import { toPublicResourceId } from '../../shared/utils/resource-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'

export type EvidenceScope = 'target_note' | 'subject_note' | 'resource'
export type EvidenceRetrievalMode = 'openai_semantic' | 'lexical_fallback'

export interface EvaluationSourceUsed {
  id: string
  title: string
  kind: 'note' | 'resource'
  scope: EvidenceScope
  excerpt: string
  chunk: number
  version: string
  similarity?: number
}

export interface EvaluationEvidenceResult {
  sourceContent: string
  sourcesUsed: EvaluationSourceUsed[]
  retrievalMode: EvidenceRetrievalMode
  semanticAlignment?: number
  matchedSubjectNotesCount: number
  embeddingWarning?: string
}

interface CachedChunkEmbedding {
  chunk: number
  sha256: string
  embedding: number[]
}

interface SourceDocDescriptor {
  model: 'note' | 'resource'
  docId: Types.ObjectId
  publicId: string
  title: string
  kind: 'note' | 'resource'
  scope: EvidenceScope
  sourceOrder: number
  version: string
  text: string
  cachedChunks: CachedChunkEmbedding[]
}

interface EvidenceCandidate extends EvaluationSourceUsed {
  chunkSha256: string
  lexicalScore: number
  rankScore: number
  sourceOrder: number
  embedding?: number[]
}

const CHUNK_CHARACTERS = 1000
const MAX_EVIDENCE_CHUNKS = 8
const MAX_EVIDENCE_CHARACTERS = 7600
const STOP_WORDS = new Set([
  'about', 'after', 'again', 'also', 'been', 'being', 'between', 'could', 'does', 'each', 'from',
  'have', 'into', 'more', 'most', 'other', 'over', 'same', 'some', 'such', 'than', 'that', 'their',
  'there', 'these', 'they', 'this', 'those', 'through', 'under', 'very', 'what', 'when', 'where',
  'which', 'while', 'with', 'would', 'your', 'explain', 'topic', 'concept', 'please', 'about',
])

function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

function terms(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? [])]
    .filter((term) => !STOP_WORDS.has(term))
}

export function splitIntoChunks(text: string): string[] {
  const normalized = text.trim()
  if (!normalized) return []
  const chunks: string[] = []
  let start = 0
  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_CHARACTERS, normalized.length)
    if (end < normalized.length) {
      const boundary = Math.max(
        normalized.lastIndexOf('\n', end),
        normalized.lastIndexOf('. ', end),
        normalized.lastIndexOf(' ', end),
      )
      if (boundary > start + Math.floor(CHUNK_CHARACTERS * 0.65)) end = boundary + 1
    }
    chunks.push(normalized.slice(start, end).trim())
    if (end >= normalized.length) break
    start = Math.max(start + 1, end - 120)
  }
  return chunks.filter(Boolean)
}

function scoreChunkLexical(chunk: string, queryTerms: string[], title: string): number {
  const lower = chunk.toLowerCase()
  const titleTerms = new Set(terms(title))
  let score = 0
  for (const term of queryTerms) {
    if (lower.includes(term)) score += titleTerms.has(term) ? 1.5 : 1
  }
  return score / Math.max(queryTerms.length, 1)
}

function normalizeCachedChunks(
  raw: Array<{ chunk: number; sha256: string; embedding: number[] }> | undefined,
): CachedChunkEmbedding[] {
  if (!raw?.length) return []
  return raw.map((item) => ({
    chunk: item.chunk,
    sha256: item.sha256,
    embedding: Array.isArray(item.embedding) ? item.embedding : [],
  }))
}

async function attachOpenAiEmbeddings(
  sources: SourceDocDescriptor[],
  candidates: EvidenceCandidate[],
  answerQuery: string,
): Promise<{ semanticAlignment: number | undefined }> {
  const sourceById = new Map(sources.map((src) => [src.publicId, src]))
  const cachedByKey = new Map<string, CachedChunkEmbedding>()

  for (const source of sources) {
    for (const cached of source.cachedChunks) {
      if (cached.embedding.length > 0) {
        cachedByKey.set(`${source.publicId}:${cached.chunk}:${cached.sha256}`, cached)
      }
    }
  }

  const missingCandidates: EvidenceCandidate[] = []
  for (const candidate of candidates) {
    const key = `${candidate.id}:${candidate.chunk}:${candidate.chunkSha256}`
    const cached = cachedByKey.get(key)
    if (cached) {
      candidate.embedding = cached.embedding
    } else {
      missingCandidates.push(candidate)
    }
  }

  const textsToEmbed = [answerQuery, ...missingCandidates.map((item) => item.excerpt)]
  const vectors = await embedTexts(textsToEmbed)
  const answerEmbedding = vectors[0] ?? []

  const updatedSourceIds = new Set<string>()
  missingCandidates.forEach((candidate, index) => {
    const vector = vectors[index + 1]
    if (vector?.length) {
      candidate.embedding = vector
      updatedSourceIds.add(candidate.id)
    }
  })

  if (updatedSourceIds.size > 0) {
    const persistOps: Array<Promise<unknown>> = []
    for (const publicId of updatedSourceIds) {
      const source = sourceById.get(publicId)
      if (!source) continue
      const chunkEmbeddings = candidates
        .filter((item) => item.id === publicId && item.embedding?.length)
        .map((item) => ({
          chunk: item.chunk,
          sha256: item.chunkSha256,
          embedding: item.embedding!,
        }))

      if (source.model === 'note') {
        persistOps.push(Note.updateOne({ _id: source.docId }, { $set: { chunkEmbeddings } }))
      } else {
        persistOps.push(StudyMaterial.updateOne({ _id: source.docId }, { $set: { chunkEmbeddings } }))
      }
    }
    await Promise.all(persistOps)
  }

  for (const candidate of candidates) {
    if (answerEmbedding.length > 0 && candidate.embedding?.length) {
      const rawSim = cosineSimilarity(answerEmbedding, candidate.embedding)
      const bounded = Math.max(0, Math.min(1, rawSim))
      candidate.similarity = Number(bounded.toFixed(3))
      candidate.rankScore =
        0.8 * bounded +
        0.2 * Math.min(1, candidate.lexicalScore) +
        (candidate.scope === 'target_note' ? 0.05 : 0)
    }
  }

  return { semanticAlignment: undefined }
}

function formatScopeLabel(scope: EvidenceScope): string {
  switch (scope) {
    case 'target_note':
      return 'target topic'
    case 'subject_note':
      return 'related subject note'
    case 'resource':
      return 'study resource'
  }
}

export async function buildEvaluationEvidence(
  publicUserId: string,
  note: NoteDocument,
  explanation: string,
  options?: { question?: string },
): Promise<EvaluationEvidenceResult> {
  const ownerId = fromPublicUserId(publicUserId)

  const [subjectNotes, materials] = await Promise.all([
    Note.find({
      userId: ownerId,
      subject: note.subject,
    })
      .select('+chunkEmbeddings')
      .sort({ updatedAt: -1 }),
    StudyMaterial.find({
      userId: ownerId,
      included: true,
      $or: [{ noteId: note._id }, { subject: note.subject }],
    })
      .select('+chunkEmbeddings')
      .sort({ createdAt: 1 }),
  ])

  const targetNoteDoc = subjectNotes.find((item) => item._id.equals(note._id)) ?? note
  const otherSubjectNotes = subjectNotes.filter((item) => !item._id.equals(note._id))

  const sources: SourceDocDescriptor[] = [
    {
      model: 'note',
      docId: targetNoteDoc._id,
      publicId: toPublicNoteId(targetNoteDoc._id),
      title: `${targetNoteDoc.title} — topic notes`,
      kind: 'note',
      scope: 'target_note',
      sourceOrder: 0,
      version: sha256Hex(targetNoteDoc.content),
      text: targetNoteDoc.content,
      cachedChunks: normalizeCachedChunks(
        (targetNoteDoc as NoteDocument & { chunkEmbeddings?: CachedChunkEmbedding[] }).chunkEmbeddings,
      ),
    },
    ...otherSubjectNotes.map((subjectNote, index) => ({
      model: 'note' as const,
      docId: subjectNote._id,
      publicId: toPublicNoteId(subjectNote._id),
      title: `${subjectNote.title} — ${subjectNote.subject} notes`,
      kind: 'note' as const,
      scope: 'subject_note' as const,
      sourceOrder: index + 1,
      version: sha256Hex(subjectNote.content),
      text: subjectNote.content,
      cachedChunks: normalizeCachedChunks(
        (subjectNote as NoteDocument & { chunkEmbeddings?: CachedChunkEmbedding[] }).chunkEmbeddings,
      ),
    })),
    ...materials.map((material, index) => ({
      model: 'resource' as const,
      docId: material._id,
      publicId: toPublicResourceId(material._id),
      title: material.title,
      kind: 'resource' as const,
      scope: 'resource' as const,
      sourceOrder: otherSubjectNotes.length + index + 1,
      version: material.sha256,
      text: material.content,
      cachedChunks: normalizeCachedChunks(
        (material as typeof material & { chunkEmbeddings?: CachedChunkEmbedding[] }).chunkEmbeddings,
      ),
    })),
  ]

  const queryTerms = terms(
    `${note.title} ${note.subject} ${options?.question ?? ''} ${explanation}`,
  ).slice(0, 100)

  const candidates: EvidenceCandidate[] = []
  for (const source of sources) {
    const chunks = splitIntoChunks(source.text)
    chunks.forEach((excerpt, index) => {
      const lexicalScore = scoreChunkLexical(excerpt, queryTerms, source.title)
      candidates.push({
        id: source.publicId,
        title: source.title,
        kind: source.kind,
        scope: source.scope,
        excerpt,
        chunk: index + 1,
        version: source.version,
        chunkSha256: sha256Hex(excerpt),
        lexicalScore,
        rankScore: lexicalScore + (source.scope === 'target_note' ? 0.05 : 0),
        sourceOrder: source.sourceOrder,
      })
    })
  }

  let retrievalMode: EvidenceRetrievalMode = 'lexical_fallback'
  let embeddingWarning: string | undefined

  if (hasOpenAiEmbeddingConfig() && candidates.length > 0) {
    const answerQuery = [options?.question, explanation].filter(Boolean).join('\n\n').trim()
    try {
      await attachOpenAiEmbeddings(sources, candidates, answerQuery || note.title)
      retrievalMode = 'openai_semantic'
    } catch (error) {
      retrievalMode = 'lexical_fallback'
      embeddingWarning = error instanceof Error ? error.message : String(error)
    }
  }

  candidates.sort((left, right) =>
    right.rankScore - left.rankScore ||
    left.sourceOrder - right.sourceOrder ||
    left.chunk - right.chunk,
  )

  // Keep the target note represented even if cross-subject notes/resources score higher,
  // and provide opening context when lexical overlap is absent.
  let selected = candidates.slice(0, MAX_EVIDENCE_CHUNKS)
  if (!selected.some((item) => item.scope === 'target_note')) {
    const targetCandidate = candidates.find((item) => item.scope === 'target_note')
    if (targetCandidate && selected.length) {
      selected = [...selected.slice(0, MAX_EVIDENCE_CHUNKS - 1), targetCandidate]
    } else if (targetCandidate) {
      selected = [targetCandidate]
    }
  }
  selected.sort((left, right) => left.sourceOrder - right.sourceOrder || left.chunk - right.chunk)

  let remaining = MAX_EVIDENCE_CHARACTERS
  const sourcesUsed: EvaluationSourceUsed[] = []
  for (const candidate of selected) {
    if (remaining <= 0) break
    const excerpt = candidate.excerpt.slice(0, remaining)
    if (!excerpt.trim()) continue
    sourcesUsed.push({
      id: candidate.id,
      title: candidate.title,
      kind: candidate.kind,
      scope: candidate.scope,
      excerpt,
      chunk: candidate.chunk,
      version: candidate.version,
      ...(candidate.similarity != null ? { similarity: candidate.similarity } : {}),
    })
    remaining -= excerpt.length
  }

  const semanticScores = sourcesUsed
    .map((item) => item.similarity)
    .filter((value): value is number => typeof value === 'number')
    .sort((a, b) => b - a)
    .slice(0, 3)

  const semanticAlignment =
    retrievalMode === 'openai_semantic' && semanticScores.length > 0
      ? Number(
          (
            semanticScores.reduce((sum, value) => sum + value, 0) / semanticScores.length
          ).toFixed(3),
        )
      : undefined

  const matchedSubjectNotesCount = new Set(
    sourcesUsed.filter((item) => item.kind === 'note').map((item) => item.id),
  ).size

  const sourceContent = sourcesUsed
    .map((source, index) => {
      const similarityTag =
        source.similarity != null ? `, semantic match ${Math.round(source.similarity * 100)}%` : ''
      return `[S${index + 1}] ${source.title} (${formatScopeLabel(source.scope)}, chunk ${source.chunk}${similarityTag})\n${source.excerpt}`
    })
    .join('\n\n')

  return {
    sourceContent,
    sourcesUsed,
    retrievalMode,
    ...(semanticAlignment != null ? { semanticAlignment } : {}),
    matchedSubjectNotesCount,
    ...(embeddingWarning ? { embeddingWarning } : {}),
  }
}
