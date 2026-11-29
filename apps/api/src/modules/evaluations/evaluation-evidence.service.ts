import { createHash } from 'node:crypto'
import type { NoteDocument } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { toPublicNoteId } from '../../shared/utils/note-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { toPublicResourceId } from '../../shared/utils/resource-id.js'

export interface EvaluationSourceUsed {
  id: string
  title: string
  kind: 'note' | 'resource'
  excerpt: string
  chunk: number
  version: string
}

interface EvidenceCandidate extends EvaluationSourceUsed {
  score: number
  sourceOrder: number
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

function terms(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? [])]
    .filter((term) => !STOP_WORDS.has(term))
}

function splitIntoChunks(text: string): string[] {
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

function scoreChunk(chunk: string, queryTerms: string[], title: string): number {
  const lower = chunk.toLowerCase()
  const titleTerms = new Set(terms(title))
  let score = 0
  for (const term of queryTerms) {
    if (lower.includes(term)) score += titleTerms.has(term) ? 1.5 : 1
  }
  return score / Math.max(queryTerms.length, 1)
}

export async function buildEvaluationEvidence(
  publicUserId: string,
  note: NoteDocument,
  explanation: string,
): Promise<{ sourceContent: string; sourcesUsed: EvaluationSourceUsed[] }> {
  const materials = await StudyMaterial.find({
    userId: fromPublicUserId(publicUserId),
    included: true,
    $or: [
      { noteId: note._id },
      { noteId: { $exists: false }, subject: note.subject },
    ],
  }).sort({ createdAt: 1 })

  const candidates: EvidenceCandidate[] = []
  const addSource = (
    id: string,
    title: string,
    kind: EvidenceCandidate['kind'],
    text: string,
    sourceOrder: number,
    version: string,
  ) => {
    const chunks = splitIntoChunks(text)
    chunks.forEach((excerpt, index) => {
      candidates.push({
        id,
        title,
        kind,
        excerpt,
        chunk: index + 1,
        version,
        score: scoreChunk(excerpt, queryTerms, title),
        sourceOrder,
      })
    })
  }

  const queryTerms = terms(`${note.title} ${note.subject} ${explanation}`).slice(0, 100)
  addSource(
    toPublicNoteId(note._id),
    `${note.title} — topic notes`,
    'note',
    note.content,
    0,
    createHash('sha256').update(note.content).digest('hex'),
  )
  materials.forEach((material, index) => {
    addSource(
      toPublicResourceId(material._id),
      material.title,
      'resource',
      material.content,
      index + 1,
      material.sha256,
    )
  })

  candidates.sort((left, right) =>
    right.score - left.score || left.sourceOrder - right.sourceOrder || left.chunk - right.chunk,
  )

  // When lexical overlap is absent, still provide the opening context instead of sending
  // an empty source. The note stays represented alongside uploaded documents when possible.
  let selected = candidates.slice(0, MAX_EVIDENCE_CHUNKS)
  if (!selected.some((item) => item.kind === 'note')) {
    const noteCandidate = candidates.find((item) => item.kind === 'note')
    if (noteCandidate && selected.length) selected = [...selected.slice(0, MAX_EVIDENCE_CHUNKS - 1), noteCandidate]
    else if (noteCandidate) selected = [noteCandidate]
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
      excerpt,
      chunk: candidate.chunk,
      version: candidate.version,
    })
    remaining -= excerpt.length
  }

  const sourceContent = sourcesUsed
    .map((source, index) => `[S${index + 1}] ${source.title} (chunk ${source.chunk})\n${source.excerpt}`)
    .join('\n\n')

  return { sourceContent, sourcesUsed }
}
