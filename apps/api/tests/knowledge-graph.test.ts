import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import { Note } from '../src/models/Note.js'
import * as ports from '../src/shared/ports/index.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { runRetentionDecayJob } from '../src/workers/jobs/retention-decay.job.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

function bioVector(text: string): number[] {
  const lower = text.toLowerCase()
  const atp = /(atp|mitochondri|oxidative|gradient|electron|membrane|respiration)/.test(lower) ? 0.95 : 0.05
  const thermo = /(entropy|thermodynamic|heat)/.test(lower) ? 0.95 : 0.05
  return [atp, thermo, 0.05]
}

describe('Phase 4 — Personalized knowledge and retention graph', () => {
  let app: FastifyInstance
  const originalEmbeddingEnabled = process.env.EMBEDDING_ENABLED
  const originalApiKey = process.env.OPENAI_API_KEY

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    await app.close()
  })

  afterEach(() => {
    process.env.EMBEDDING_ENABLED = originalEmbeddingEnabled
    process.env.OPENAI_API_KEY = originalApiKey
    vi.restoreAllMocks()
  })

  it('builds and updates per-user subject, note, concept nodes and semantic edges after evaluation', async () => {
    const owner = await registerTestUser(app, { email: 'graph-owner@test.com' })
    const intruder = await registerTestUser(app, { email: 'graph-intruder@test.com' })

    const bioTarget = await createTestNote(app, owner, {
      title: 'Cellular Respiration',
      subject: 'Biology',
      content: 'Mitochondria synthesize ATP using an electrochemical proton gradient.',
    })
    const bioRelated = await createTestNote(app, owner, {
      title: 'Electron Transport Chain',
      subject: 'Biology',
      content: 'Electron carriers pump protons across the inner mitochondrial membrane to build a gradient.',
    })
    await createTestNote(app, owner, {
      title: 'Thermodynamics',
      subject: 'Physics',
      content: 'Entropy describes disorder in thermal systems.',
    })
    await createTestNote(app, intruder, {
      title: 'Intruder Topic',
      subject: 'Biology',
      content: 'Secret intruder biology notes.',
    })

    process.env.EMBEDDING_ENABLED = 'true'
    process.env.OPENAI_API_KEY = 'test-openai-key'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('/embeddings')) {
        const body = JSON.parse(String(init?.body)) as { input: string[] }
        return new Response(
          JSON.stringify({
            data: body.input.map((text, index) => ({
              index,
              embedding: bioVector(text),
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      throw new Error(`Unexpected fetch URL: ${String(url)}`)
    })

    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => ({
        correctness: 78,
        clarity: 84,
        completeness: 72,
        feedback: {
          strengths: ['Explained ATP synthesis clearly'],
          missingConcepts: ['Chemiosmotic coupling'],
          improvementTip: 'Connect the proton gradient directly to ATP synthase rotation.',
        },
        subConcepts: [
          { name: 'ATP synthesis', covered: true, score: 90 },
          { name: 'Chemiosmotic coupling', covered: false, score: 30 },
        ],
        misconceptions: ['Thought glycolysis happens inside mitochondria'],
        nextPrompt: 'Where in the cell does glycolysis take place?',
      })),
    })

    const evalRes = await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${owner.token}` },
      payload: {
        noteId: bioTarget.id,
        explanationText:
          'Mitochondria synthesize ATP using a proton gradient built by electron transport across the inner mitochondrial membrane.',
      },
    })
    expect(evalRes.statusCode).toBe(200)
    const evalBody = evalRes.json()

    const graphRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/knowledge-graph',
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(graphRes.statusCode).toBe(200)
    const graph = graphRes.json()

    expect(graph.summary.subjectCount).toBe(2)
    expect(graph.summary.noteCount).toBe(3)
    expect(graph.summary.conceptCount).toBe(2)
    expect(graph.nodes.some((n: { label: string }) => n.label === 'Intruder Topic')).toBe(false)

    const targetNode = graph.nodes.find((n: { noteId?: string; kind: string }) => n.kind === 'note' && n.noteId === bioTarget.id)
    expect(targetNode).toBeTruthy()
    expect(targetNode.retentionScore).toBe(evalBody.updatedNoteState.retentionHealth)
    expect(targetNode.lastLectorScore).toBe(evalBody.lectorScore)
    expect(targetNode.practiceCount).toBe(1)
    expect(targetNode.misconceptions).toContain('Thought glycolysis happens inside mitochondria')

    const strongConcept = graph.nodes.find((n: { kind: string; label: string }) => n.kind === 'concept' && n.label === 'ATP synthesis')
    const weakConcept = graph.nodes.find((n: { kind: string; label: string }) => n.kind === 'concept' && n.label === 'Chemiosmotic coupling')
    expect(strongConcept?.masteryState).toBe('strong')
    expect(strongConcept?.retentionScore).toBe(90)
    expect(weakConcept?.masteryState).toBe('weak')
    expect(weakConcept?.retentionScore).toBe(30)

    const semanticEdge = graph.edges.find(
      (e: { kind: string; from: string; to: string }) =>
        e.kind === 'semantic_link' &&
        [e.from, e.to].includes(`note:${bioTarget.id}`) &&
        [e.from, e.to].includes(`note:${bioRelated.id}`),
    )
    expect(semanticEdge).toBeTruthy()
    expect(semanticEdge.weight).toBeGreaterThan(0.8)

    // Subject filter
    const bioGraphRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/knowledge-graph?subject=Biology',
      headers: { authorization: `Bearer ${owner.token}` },
    })
    expect(bioGraphRes.statusCode).toBe(200)
    expect(bioGraphRes.json().summary.subjectCount).toBe(1)
    expect(bioGraphRes.json().summary.noteCount).toBe(2)

    // Pipeline trace records graph_update stage
    const traceRes = await app.inject({
      method: 'GET',
      url: `/api/v1/evaluations/${evalBody.evaluationId}/pipeline`,
      headers: { authorization: `Bearer ${owner.token}` },
    })
    const graphStage = traceRes.json().stages.find((s: { name: string }) => s.name === 'graph_update')
    expect(graphStage?.status).toBe('succeeded')
    expect(graphStage?.meta?.conceptNodesUpdated).toBe(2)
    expect(graphStage?.meta?.semanticLinksCount).toBeGreaterThanOrEqual(1)
  })

  it('blends concept scores across reviews, reflects retention decay, and cleans up deleted notes', async () => {
    const session = await registerTestUser(app, { email: 'graph-decay@test.com' })
    const note = await createTestNote(app, session, {
      title: 'Binary Trees',
      subject: 'Computer Science',
      content: 'Each node in a binary tree has at most two children: left and right.',
    })

    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => ({
        correctness: 60,
        clarity: 70,
        completeness: 60,
        feedback: {
          strengths: ['Mentioned left and right children'],
          missingConcepts: ['Tree height'],
          improvementTip: 'Explain balanced vs skewed tree height.',
        },
        subConcepts: [{ name: 'Node branching', covered: true, score: 50 }],
        misconceptions: [],
        nextPrompt: 'What is the maximum number of children per node?',
      })),
    })

    await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: {
        noteId: note.id,
        explanationText: 'A binary tree node points to a left child and a right child, organizing hierarchical values.',
      },
    })

    // Second evaluation improves Node branching to 90 -> blended = round(50 * 0.4 + 90 * 0.6) = 74
    vi.spyOn(ports, 'createLLMProvider').mockReturnValue({
      evaluateFeynman: vi.fn(async () => ({
        correctness: 90,
        clarity: 90,
        completeness: 90,
        feedback: {
          strengths: ['Clear explanation'],
          missingConcepts: [],
          improvementTip: 'Great work.',
        },
        subConcepts: [{ name: 'Node branching', covered: true, score: 90 }],
        misconceptions: [],
        nextPrompt: 'How does traversal work?',
      })),
    })

    await app.inject({
      method: 'POST',
      url: '/api/v1/evaluations/feynman',
      headers: { authorization: `Bearer ${session.token}` },
      payload: {
        noteId: note.id,
        explanationText: 'Binary trees restrict each parent node to at most two child references, enabling logarithmic search when balanced.',
      },
    })

    let graphRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/knowledge-graph',
      headers: { authorization: `Bearer ${session.token}` },
    })
    let conceptNode = graphRes.json().nodes.find((n: { kind: string }) => n.kind === 'concept')
    expect(conceptNode?.retentionScore).toBe(74)

    // Make the note overdue and run decay job
    await Note.findByIdAndUpdate(fromPublicNoteId(note.id), {
      $set: {
        nextReviewDate: new Date('2026-09-01T00:00:00.000Z'),
        retentionHealth: 85,
      },
    })
    await runRetentionDecayJob(new Date('2026-09-05T00:00:00.000Z'))

    graphRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/knowledge-graph',
      headers: { authorization: `Bearer ${session.token}` },
    })
    const decayedNoteNode = graphRes.json().nodes.find((n: { kind: string }) => n.kind === 'note')
    expect(decayedNoteNode?.retentionScore).toBe(65)
    expect(decayedNoteNode?.masteryState).toBe('overdue')
    conceptNode = graphRes.json().nodes.find((n: { kind: string }) => n.kind === 'concept')
    expect(conceptNode?.retentionScore).toBe(54)
    expect(conceptNode?.masteryState).toBe('overdue')

    // Delete the note -> graph nodes & edges cleaned up
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/notes/${note.id}`,
      headers: { authorization: `Bearer ${session.token}` },
    })
    expect(delRes.statusCode).toBe(200)

    const emptyGraphRes = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard/knowledge-graph',
      headers: { authorization: `Bearer ${session.token}` },
    })
    expect(emptyGraphRes.json().summary.totalNodes).toBe(0)
    expect(emptyGraphRes.json().summary.totalEdges).toBe(0)
  })
})
