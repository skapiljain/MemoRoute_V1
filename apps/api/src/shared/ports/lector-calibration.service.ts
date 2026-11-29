import type {
  FeynmanEvaluationAssessment,
  FeynmanEvaluationResult,
  SubConceptScore,
} from './llm-provider.js'

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function computeLectorScore(correctness: number, clarity: number, completeness: number): number {
  return Number(((correctness * 0.5 + clarity * 0.3 + completeness * 0.2) / 10).toFixed(1))
}

export function buildDefaultSubConcepts(topic: string, missingConcepts: string[]): SubConceptScore[] {
  if (missingConcepts.length === 0) {
    return [{ name: `${topic} core idea`, covered: true, score: 85 }]
  }

  return missingConcepts.slice(0, 4).map((name) => ({
    name,
    covered: false,
    score: 0,
  }))
}

export interface CalibrationOptions {
  semanticAlignment?: number
  retrievalMode?: 'openai_semantic' | 'lexical_fallback'
}

export function applyLectorCalibration(
  result: FeynmanEvaluationAssessment,
  userExplanation: string,
  options?: CalibrationOptions,
): FeynmanEvaluationResult {
  const wordCount = userExplanation.trim().split(/\s+/).filter(Boolean).length
  let { correctness, clarity, completeness } = result
  const calibrationSignals: string[] = []

  if (wordCount < 15) {
    completeness = Math.min(completeness, 45)
    clarity = Math.min(clarity, 55)
    calibrationSignals.push('short_explanation_cap')
  } else if (wordCount < 30) {
    completeness = Math.min(completeness, 65)
    calibrationSignals.push('brief_explanation_cap')
  }

  const subConcepts = result.subConcepts ?? []
  if (subConcepts.length > 0) {
    const coveredCount = subConcepts.filter((item) => item.covered).length
    const coverageRatio = coveredCount / subConcepts.length
    if (coverageRatio < 0.4) {
      completeness = Math.min(completeness, 50)
      calibrationSignals.push('low_subconcept_coverage_cap')
    } else if (coverageRatio < 0.7) {
      completeness = Math.min(completeness, 75)
      calibrationSignals.push('partial_subconcept_coverage_cap')
    }
  }

  if ((result.misconceptions ?? []).length >= 2) {
    correctness = Math.min(correctness, 70)
    calibrationSignals.push('multiple_misconceptions_cap')
  } else if ((result.misconceptions ?? []).length === 1) {
    correctness = Math.min(correctness, 82)
    calibrationSignals.push('single_misconception_cap')
  }

  if (
    options?.retrievalMode === 'openai_semantic' &&
    typeof options.semanticAlignment === 'number'
  ) {
    if (options.semanticAlignment < 0.25) {
      correctness = Math.min(correctness, 50)
      completeness = Math.min(completeness, 45)
      calibrationSignals.push('low_semantic_alignment_cap')
    } else if (options.semanticAlignment < 0.4) {
      correctness = Math.min(correctness, 75)
      completeness = Math.min(completeness, 70)
      calibrationSignals.push('partial_semantic_alignment_cap')
    }
  }

  correctness = clamp(Math.round(correctness), 0, 100)
  clarity = clamp(Math.round(clarity), 0, 100)
  completeness = clamp(Math.round(completeness), 0, 100)

  const lectorScore = clamp(computeLectorScore(correctness, clarity, completeness), 0, 10)

  return {
    ...result,
    lectorScore,
    correctness,
    clarity,
    completeness,
    subConcepts,
    misconceptions: result.misconceptions ?? [],
    ...(calibrationSignals.length > 0 ? { calibrationSignals } : {}),
    nextPrompt:
      result.nextPrompt ||
      `Explain ${result.feedback.missingConcepts[0] ?? 'the core idea'} in simple terms as if teaching a beginner.`,
  }
}
