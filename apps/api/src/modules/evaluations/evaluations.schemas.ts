import { z } from 'zod'

export const feynmanJsonBodySchema = z.object({
  noteId: z.string().min(1),
  explanationText: z.string().min(1, 'Explanation text is required for text mode'),
  selfRating: z.number().min(1).max(10).optional(),
  questionId: z.string().min(1).optional(),
})

export type FeynmanJsonBody = z.infer<typeof feynmanJsonBodySchema>

export interface SubConceptResponse {
  name: string
  covered: boolean
  score: number
}

export interface RetentionImpactResponse {
  intervalDays: number
  reason: string
}

export interface EvaluationSourceResponse {
  id: string
  title: string
  kind: 'note' | 'resource'
  scope?: 'target_note' | 'subject_note' | 'resource'
  excerpt: string
  chunk: number
  version: string
  similarity?: number
}

export interface PracticeQuestionResponse {
  id: string
  question: string
  score?: number
  adopted: boolean
  source: 'ai' | 'user'
  lastAnsweredAt?: string
}

export interface FeynmanEvaluationResponse {
  evaluationId: string
  noteId: string
  lectorScore: number
  correctness: number
  clarity: number
  completeness: number
  transcript?: string
  feedback: {
    strengths: string[]
    missingConcepts: string[]
    improvementTip: string
  }
  subConcepts: SubConceptResponse[]
  misconceptions: string[]
  nextPrompt: string
  retentionImpact: RetentionImpactResponse
  answeredQuestionId?: string
  practiceQuestions: PracticeQuestionResponse[]
  updatedNoteState: {
    practiceCount: number
    lastPracticed: string
    retentionHealth: number
    nextReviewDate: string
  }
  sourcesUsed: EvaluationSourceResponse[]
  semanticAlignment?: number
  retrievalMode?: 'openai_semantic' | 'lexical_fallback'
}

export interface EvaluationDetailResponse {
  id: string
  noteId: string
  mode: 'voice' | 'text'
  transcript?: string
  selfRating?: number
  lectorScore: number
  correctness: number
  clarity: number
  completeness: number
  feedback: {
    strengths: string[]
    missingConcepts: string[]
    improvementTip: string
  }
  subConcepts: SubConceptResponse[]
  misconceptions: string[]
  nextPrompt?: string
  retentionImpact?: RetentionImpactResponse
  audioUrl?: string
  sourcesUsed: EvaluationSourceResponse[]
  semanticAlignment?: number
  retrievalMode?: 'openai_semantic' | 'lexical_fallback'
  createdAt: string
}

export interface PipelineStageResponse {
  name: string
  status: 'running' | 'succeeded' | 'failed'
  startedAt: string
  endedAt?: string
  durationMs?: number
  error?: string
  meta?: Record<string, unknown>
}

export interface EvaluationPipelineResponse {
  evaluationId: string
  noteId: string
  runId: string
  kind: 'evaluation' | 'note_index'
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  tokensIn: number
  tokensOut: number
  costUsd: number
  createdAt: string
  stages: PipelineStageResponse[]
}
