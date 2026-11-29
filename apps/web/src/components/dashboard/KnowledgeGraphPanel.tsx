import { ArrowRight, GitBranch, Network, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useNotes, type NoteItem } from '../../context/NotesContext'
import { useApi } from '../../lib/api/client'
import {
  fetchKnowledgeGraph,
  type KnowledgeGraphEdge,
  type KnowledgeGraphNode,
  type KnowledgeGraphResponse,
} from '../../lib/api/dashboard.api'

interface PositionedNode extends KnowledgeGraphNode {
  x: number
  y: number
  radius: number
}

const STATE_STYLE: Record<
  KnowledgeGraphNode['masteryState'],
  { stroke: string; fill: string; badge: string; label: string }
> = {
  strong: {
    stroke: '#34d399',
    fill: 'rgba(16, 185, 129, 0.16)',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    label: 'Strong',
  },
  learning: {
    stroke: '#e8c89b',
    fill: 'rgba(232, 200, 155, 0.14)',
    badge: 'bg-[#e8c89b]/15 text-[#e8c89b] border-[#e8c89b]/30',
    label: 'Learning',
  },
  weak: {
    stroke: '#fb7185',
    fill: 'rgba(244, 63, 94, 0.16)',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    label: 'Needs review',
  },
  overdue: {
    stroke: '#f59e0b',
    fill: 'rgba(245, 158, 11, 0.18)',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    label: 'Overdue',
  },
}

function layoutGraph(
  nodes: KnowledgeGraphNode[],
  edges: KnowledgeGraphEdge[],
): { positioned: PositionedNode[]; width: number; height: number } {
  const width = 820
  const height = 460
  const cx = width / 2
  const cy = height / 2

  const subjects = nodes.filter((n) => n.kind === 'subject')
  const notes = nodes.filter((n) => n.kind === 'note')
  const concepts = nodes.filter((n) => n.kind === 'concept')

  const parentMap = new Map<string, string>()
  for (const edge of edges) {
    if (edge.kind === 'contains') {
      parentMap.set(edge.to, edge.from)
    }
  }

  const posMap = new Map<string, PositionedNode>()

  subjects.forEach((subject, idx) => {
    if (subjects.length === 1) {
      posMap.set(subject.id, { ...subject, x: cx, y: cy, radius: 28 })
      return
    }
    const angle = (idx / subjects.length) * Math.PI * 2 - Math.PI / 2
    const r = 95
    posMap.set(subject.id, {
      ...subject,
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      radius: 26,
    })
  })

  const notesBySubject = new Map<string, KnowledgeGraphNode[]>()
  for (const note of notes) {
    const parentId = parentMap.get(note.id) ?? ''
    const list = notesBySubject.get(parentId) ?? []
    list.push(note)
    notesBySubject.set(parentId, list)
  }

  for (const [subjectId, subjectNotes] of notesBySubject.entries()) {
    const parent = posMap.get(subjectId)
    const originX = parent?.x ?? cx
    const originY = parent?.y ?? cy
    const baseAngle = parent && subjects.length > 1 ? Math.atan2(originY - cy, originX - cx) : -Math.PI / 2
    const span = subjects.length > 1 ? Math.PI * 1.15 : Math.PI * 2
    const orbit = subjects.length === 1 ? 135 : 108

    subjectNotes.forEach((note, idx) => {
      const offset =
        subjectNotes.length === 1
          ? 0
          : ((idx / Math.max(subjectNotes.length - (subjects.length === 1 ? 0 : 1), 1)) - (subjects.length === 1 ? 0 : 0.5)) *
            span
      const angle = baseAngle + offset
      posMap.set(note.id, {
        ...note,
        x: Math.max(48, Math.min(width - 48, originX + Math.cos(angle) * orbit)),
        y: Math.max(48, Math.min(height - 48, originY + Math.sin(angle) * orbit)),
        radius: 21,
      })
    })
  }

  const conceptsByNote = new Map<string, KnowledgeGraphNode[]>()
  for (const concept of concepts) {
    const parentId = parentMap.get(concept.id) ?? ''
    const list = conceptsByNote.get(parentId) ?? []
    list.push(concept)
    conceptsByNote.set(parentId, list)
  }

  for (const [noteId, noteConcepts] of conceptsByNote.entries()) {
    const parent = posMap.get(noteId)
    const originX = parent?.x ?? cx
    const originY = parent?.y ?? cy
    const outward = Math.atan2(originY - cy, originX - cx)
    const spread = Math.min(Math.PI * 0.9, Math.max(0.55, noteConcepts.length * 0.45))
    const orbit = 68

    noteConcepts.forEach((concept, idx) => {
      const step = noteConcepts.length === 1 ? 0 : idx / (noteConcepts.length - 1) - 0.5
      const angle = outward + step * spread
      posMap.set(concept.id, {
        ...concept,
        x: Math.max(30, Math.min(width - 30, originX + Math.cos(angle) * orbit)),
        y: Math.max(30, Math.min(height - 30, originY + Math.sin(angle) * orbit)),
        radius: 13,
      })
    })
  }

  return {
    positioned: nodes.map((node) => posMap.get(node.id) ?? { ...node, x: cx, y: cy, radius: 18 }),
    width,
    height,
  }
}

function truncateLabel(value: string, maxLength = 20): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value
}

function buildLocalKnowledgeGraph(notes: NoteItem[], subject?: string): KnowledgeGraphResponse {
  const filtered = subject ? notes.filter((n) => n.subject === subject) : notes
  const subjects = Array.from(new Set(filtered.map((n) => n.subject)))
  const nodes: KnowledgeGraphNode[] = []
  const edges: KnowledgeGraphEdge[] = []

  const masteryFor = (score: number): KnowledgeGraphNode['masteryState'] =>
    score >= 80 ? 'strong' : score < 55 ? 'weak' : 'learning'

  for (const subj of subjects) {
    const subjNotes = filtered.filter((n) => n.subject === subj)
    const avg = subjNotes.length
      ? Math.round(subjNotes.reduce((s, n) => s + (n.retentionHealth ?? 70), 0) / subjNotes.length)
      : 0
    const subjId = `subject:${subj.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    nodes.push({
      id: subjId,
      kind: 'subject',
      label: subj,
      subject: subj,
      retentionScore: avg,
      masteryState: masteryFor(avg),
      practiceCount: subjNotes.reduce((s, n) => s + n.practiceCount, 0),
      misconceptions: [],
    })

    for (const note of subjNotes) {
      const score = note.retentionHealth ?? 70
      const noteNodeId = `note:${note.id}`
      nodes.push({
        id: noteNodeId,
        kind: 'note',
        label: note.title,
        subject: note.subject,
        noteId: note.id,
        retentionScore: score,
        lastLectorScore: note.lectorScore,
        masteryState: masteryFor(score),
        practiceCount: note.practiceCount,
        misconceptions: [],
        nextReviewDate: note.nextReviewDate,
      })
      edges.push({
        id: `${subjId}->${noteNodeId}:contains`,
        from: subjId,
        to: noteNodeId,
        subject: note.subject,
        kind: 'contains',
        weight: 1,
      })
    }
  }

  const noteNodes = nodes.filter((n) => n.kind === 'note')
  const avgRetention = noteNodes.length
    ? Math.round(noteNodes.reduce((s, n) => s + n.retentionScore, 0) / noteNodes.length)
    : 0

  return {
    summary: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      subjectCount: subjects.length,
      noteCount: noteNodes.length,
      conceptCount: 0,
      strongCount: noteNodes.filter((n) => n.masteryState === 'strong').length,
      learningCount: noteNodes.filter((n) => n.masteryState === 'learning').length,
      weakCount: noteNodes.filter((n) => n.masteryState === 'weak').length,
      overdueCount: 0,
      averageRetentionScore: avgRetention,
    },
    nodes,
    edges,
  }
}

export function KnowledgeGraphPanel({
  compact = false,
  refreshKey,
}: {
  compact?: boolean
  refreshKey?: string | number
}) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { notes } = useNotes()
  const [graph, setGraph] = useState<KnowledgeGraphResponse | null>(null)
  const [subjectFilter, setSubjectFilter] = useState<string>('')
  const [allSubjects, setAllSubjects] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadGraph = useCallback(async (subject?: string) => {
    if (!useApi) {
      const local = buildLocalKnowledgeGraph(notes, subject || undefined)
      setGraph(local)
      if (!subject) {
        setAllSubjects(Array.from(new Set(notes.map((n) => n.subject))).sort())
      }
      setSelectedId((prev) =>
        prev && local.nodes.some((n) => n.id === prev)
          ? prev
          : local.nodes.find((n) => n.kind === 'note')?.id ?? local.nodes[0]?.id ?? null,
      )
      setLoading(false)
      return
    }

    if (authLoading || !isAuthenticated) {
      return
    }

    setLoading(true)
    setError('')
    try {
      const data = await fetchKnowledgeGraph(subject || undefined)
      setGraph(data)
      if (!subject) {
        const subjects = Array.from(
          new Set(data.nodes.filter((n) => n.kind === 'subject').map((n) => n.subject)),
        ).sort()
        setAllSubjects(subjects)
      }
      setSelectedId((prev) => {
        if (prev && data.nodes.some((n) => n.id === prev)) return prev
        return (
          data.nodes.find((n) => n.kind === 'note')?.id ??
          data.nodes[0]?.id ??
          null
        )
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load knowledge graph.')
    } finally {
      setLoading(false)
    }
  }, [authLoading, isAuthenticated, notes])

  useEffect(() => {
    void loadGraph(subjectFilter)
  }, [loadGraph, subjectFilter, refreshKey])

  const { positioned, width, height } = useMemo(() => {
    if (!graph) return { positioned: [], width: 820, height: 460 }
    return layoutGraph(graph.nodes, graph.edges)
  }, [graph])

  const positionLookup = useMemo(
    () => new Map(positioned.map((node) => [node.id, node])),
    [positioned],
  )

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedId) ?? null,
    [graph, selectedId],
  )

  const connectedSemanticLinks = useMemo(() => {
    if (!graph || !selectedNode) return []
    return graph.edges
      .filter(
        (edge) =>
          edge.kind === 'semantic_link' &&
          (edge.from === selectedNode.id || edge.to === selectedNode.id),
      )
      .map((edge) => {
        const peerId = edge.from === selectedNode.id ? edge.to : edge.from
        const peer = graph.nodes.find((n) => n.id === peerId)
        return peer ? { peer, weight: edge.weight } : null
      })
      .filter((item): item is { peer: KnowledgeGraphNode; weight: number } => Boolean(item))
  }, [graph, selectedNode])

  return (
    <section
      className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
      aria-labelledby="knowledge-graph-heading"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#e8c89b]">
            <Network className="h-3.5 w-3.5" /> Personalized Knowledge Graph
          </p>
          <h2 id="knowledge-graph-heading" className="mt-1 text-xl font-semibold text-white">
            Your concept mastery &amp; retention map
          </h2>
          <p className="mt-1 text-xs text-white/50">
            Updates automatically after every evaluation and connects conceptually related topics within each subject.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {allSubjects.length > 0 && (
            <select
              aria-label="Filter graph by subject"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
              className="rounded-lg border border-white/15 bg-[#191b1c] px-3 py-2 text-xs text-white"
            >
              <option value="">All subjects</option>
              {allSubjects.map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadGraph(subjectFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75 transition hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {compact && (
            <Link
              to="/graph"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e8c89b]/15 px-3 py-2 text-xs font-semibold text-[#e8c89b] transition hover:bg-[#e8c89b]/25"
            >
              Open full graph <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {graph && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-white/45">Avg retention</p>
            <p className="mt-0.5 text-lg font-semibold text-white tabular-nums">
              {graph.summary.averageRetentionScore}%
            </p>
          </div>
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-emerald-300/75">Strong</p>
            <p className="mt-0.5 text-lg font-semibold text-emerald-300 tabular-nums">
              {graph.summary.strongCount}
            </p>
          </div>
          <div className="rounded-lg border border-[#e8c89b]/20 bg-[#e8c89b]/5 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#e8c89b]/75">Learning</p>
            <p className="mt-0.5 text-lg font-semibold text-[#e8c89b] tabular-nums">
              {graph.summary.learningCount}
            </p>
          </div>
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-rose-300/75">Weak</p>
            <p className="mt-0.5 text-lg font-semibold text-rose-300 tabular-nums">
              {graph.summary.weakCount}
            </p>
          </div>
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-amber-300/75">Overdue</p>
            <p className="mt-0.5 text-lg font-semibold text-amber-300 tabular-nums">
              {graph.summary.overdueCount}
            </p>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </p>
      )}

      {!loading && graph && graph.nodes.length === 0 && (
        <div className="mt-5 rounded-lg border border-dashed border-white/15 p-8 text-center">
          <p className="text-sm font-medium text-white">No topics in your graph yet.</p>
          <p className="mt-1 text-xs text-white/50">
            Add a topic and complete a practice answer to start building your personalized retention map.
          </p>
          <Link
            to="/topics/new"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#e8c89b] px-4 py-2 text-xs font-semibold text-[#211b18]"
          >
            Add a topic <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {graph && graph.nodes.length > 0 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#121416] p-3 lg:col-span-2">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label="Personalized knowledge and retention graph"
              className="h-auto w-full select-none"
            >
              {graph.edges.map((edge) => {
                const from = positionLookup.get(edge.from)
                const to = positionLookup.get(edge.to)
                if (!from || !to) return null
                const isSemantic = edge.kind === 'semantic_link'
                const isHighlighted =
                  selectedId !== null && (edge.from === selectedId || edge.to === selectedId)
                return (
                  <line
                    key={edge.id}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={isSemantic ? '#e8c89b' : 'rgba(255,255,255,0.18)'}
                    strokeOpacity={isSemantic ? (isHighlighted ? 0.9 : 0.45) : isHighlighted ? 0.65 : 0.25}
                    strokeWidth={isSemantic ? Math.max(1.5, edge.weight * 3) : 1.2}
                    strokeDasharray={isSemantic ? '5 4' : undefined}
                  />
                )
              })}

              {positioned.map((node) => {
                const style = STATE_STYLE[node.masteryState]
                const isSelected = node.id === selectedId
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelectedId(node.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        r={node.radius + 6}
                        fill="none"
                        stroke="#ffffff"
                        strokeOpacity={0.7}
                        strokeWidth={1.5}
                      />
                    )}
                    <circle
                      r={node.radius}
                      fill={style.fill}
                      stroke={style.stroke}
                      strokeWidth={isSelected ? 2.6 : 1.8}
                    />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      fill="#f5efe8"
                      fontSize={node.kind === 'concept' ? 9 : 11}
                      fontWeight={600}
                    >
                      {node.retentionScore}%
                    </text>
                    <text
                      textAnchor="middle"
                      y={node.radius + 13}
                      fill="rgba(245, 239, 232, 0.82)"
                      fontSize={node.kind === 'subject' ? 11 : node.kind === 'note' ? 10 : 9}
                      fontWeight={node.kind === 'subject' ? 700 : 500}
                    >
                      {truncateLabel(node.label, node.kind === 'concept' ? 16 : 22)}
                    </text>
                  </g>
                )
              })}
            </svg>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-white/50">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> Strong (≥80%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#e8c89b]" /> Learning
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> Weak (&lt;55%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Overdue
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[#e8c89b]/80">
                <GitBranch className="h-3 w-3" /> Dashed = semantic link
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            {selectedNode ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#e8c89b]">
                      {selectedNode.kind} · {selectedNode.subject}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-white">
                      {selectedNode.label}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATE_STYLE[selectedNode.masteryState].badge}`}
                  >
                    {STATE_STYLE[selectedNode.masteryState].label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                    <p className="text-white/45">Retention</p>
                    <p className="mt-0.5 text-base font-semibold text-white tabular-nums">
                      {selectedNode.retentionScore}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                    <p className="text-white/45">Practices</p>
                    <p className="mt-0.5 text-base font-semibold text-white tabular-nums">
                      {selectedNode.practiceCount}
                    </p>
                  </div>
                  {selectedNode.lastLectorScore != null && (
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                      <p className="text-white/45">Last score</p>
                      <p className="mt-0.5 text-base font-semibold text-white tabular-nums">
                        {selectedNode.lastLectorScore.toFixed(1)}/10
                      </p>
                    </div>
                  )}
                  {selectedNode.nextReviewDate && (
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                      <p className="text-white/45">Next review</p>
                      <p className="mt-0.5 text-sm font-medium text-white tabular-nums">
                        {selectedNode.nextReviewDate}
                      </p>
                    </div>
                  )}
                </div>

                {selectedNode.semanticAlignment != null && (
                  <p className="text-xs text-white/65">
                    Semantic note match:{' '}
                    <span className="font-semibold text-[#e8c89b]">
                      {Math.round(selectedNode.semanticAlignment * 100)}%
                    </span>
                  </p>
                )}

                {selectedNode.misconceptions.length > 0 && (
                  <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3">
                    <p className="text-[11px] font-semibold text-rose-200">Misconceptions flagged</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-rose-100/80">
                      {selectedNode.misconceptions.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {connectedSemanticLinks.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                      Related notes in {selectedNode.subject}
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
                      {connectedSemanticLinks.map(({ peer, weight }) => (
                        <li key={peer.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(peer.id)}
                            className="flex w-full items-center justify-between rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left text-xs text-white/80 hover:border-[#e8c89b]/40"
                          >
                            <span className="truncate">{peer.label}</span>
                            <span className="ml-2 shrink-0 text-[#e8c89b] tabular-nums">
                              {Math.round(weight * 100)}%
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedNode.noteId && (
                  <Link
                    to={`/practice/${selectedNode.noteId}`}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e8c89b] px-4 py-2.5 text-xs font-semibold text-[#211b18] transition hover:bg-[#f0d8b6]"
                  >
                    Practice this topic <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-xs text-white/50">Click any node in the graph to inspect retention and links.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
