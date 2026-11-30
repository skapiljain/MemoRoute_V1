import { randomBytes } from 'node:crypto'
import { env } from '../../config/env.js'
import { getLLMSettings } from '../ports/llm-settings.js'

export interface GeneratedPracticeQuestion {
  question: string
}

export function createPracticeQuestionId(): string {
  return `pq_${Date.now()}_${randomBytes(3).toString('hex')}`
}

function buildFallbackQuestions(title: string, count: number): GeneratedPracticeQuestion[] {
  const templates = [
    `Explain "${title}" in simple words as if teaching a beginner.`,
    `What is the main idea behind "${title}" and why does it matter?`,
    `Describe one real-world example where "${title}" is used.`,
    `What are the most common mistakes students make about "${title}"?`,
    `How would you connect "${title}" to something you already know?`,
    `What would break or fail if you misunderstood "${title}"?`,
    `Walk through the main steps or relationships involved in "${title}".`,
    `What are the limitations of "${title}", and when would another approach be useful?`,
  ]

  return templates.slice(0, count).map((question) => ({ question }))
}

async function openAiGenerateQuestions(
  title: string,
  subject: string,
  content: string,
  count: number,
  existingQuestions: string[],
): Promise<GeneratedPracticeQuestion[]> {
  const settings = getLLMSettings()
  const apiKey = settings.provider === 'groq'
    ? env.GROQ_API_KEY
    : settings.provider === 'openai'
      ? env.OPENAI_API_KEY
      : undefined
  if (!apiKey) {
    return buildFallbackQuestions(title, count)
  }

  const baseUrl = (settings.provider === 'groq'
    ? env.GROQ_LLM_BASE_URL
    : env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const existingBlock =
    existingQuestions.length > 0
      ? `\nAvoid repeating these existing questions:\n${existingQuestions.map((q) => `- ${q}`).join('\n')}`
      : ''

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You create Feynman-style practice questions from study notes. Return ONLY JSON: {"questions":[{"question":"..."}]}. Questions must test understanding, not memorization.',
        },
        {
          role: 'user',
          content: `Subject: ${subject}\nTopic: ${title}\nNotes:\n${content.slice(0, 6000)}\n\nGenerate ${count} distinct practice questions.${existingBlock}`,
        },
      ],
    }),
  })

  if (!response.ok) {
    return buildFallbackQuestions(title, count)
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }

  const raw = payload.choices?.[0]?.message?.content ?? '{}'
  const cleaned = raw.replace(/```json|```/g, '').trim()
  const parsed = JSON.parse(cleaned) as { questions?: Array<{ question?: string }> }
  const questions = (parsed.questions ?? [])
    .map((item) => ({ question: String(item.question ?? '').trim() }))
    .filter((item) => item.question.length > 0)

  if (questions.length === 0) {
    return buildFallbackQuestions(title, count)
  }

  return questions.slice(0, count)
}

export async function generatePracticeQuestionsFromContent(
  title: string,
  subject: string,
  content: string,
  options?: { count?: number; existingQuestions?: string[] },
): Promise<GeneratedPracticeQuestion[]> {
  const count = Math.max(1, Math.min(8, options?.count ?? 3))
  const existingQuestions = options?.existingQuestions ?? []

  let generated: GeneratedPracticeQuestion[] = []
  if (env.NODE_ENV !== 'test') {
    try {
      generated = await openAiGenerateQuestions(title, subject, content, count, existingQuestions)
    } catch {
      // Basic recall questions remain available if question generation is unavailable.
    }
  }
  const seen = new Set(existingQuestions.map((question) => question.trim().toLowerCase()))
  const result: GeneratedPracticeQuestion[] = []
  for (const item of [...generated, ...buildFallbackQuestions(title, 8)]) {
    const key = item.question.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(item)
    if (result.length === count) return result
  }
  // Appending to a large existing bank still needs unique questions.
  let variation = 1
  while (result.length < count) {
    const question = `For example ${variation++}, apply "${title}" to a new situation and explain your reasoning.`
    if (seen.has(question.toLowerCase())) continue
    seen.add(question.toLowerCase())
    result.push({ question })
  }
  return result
}
