import { env } from '../../config/env.js'
import type { FeynmanEvaluationAssessment, FeynmanEvaluationInput, LLMProvider } from './llm-provider.js'
import { buildFeynmanEvaluationPrompt, parseFeynmanAssessment } from './feynman-evaluation.js'

export class GroqLLMProvider implements LLMProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model = env.GROQ_LLM_MODEL,
    private readonly baseUrl = env.GROQ_LLM_BASE_URL,
  ) {}

  async evaluateFeynman(input: FeynmanEvaluationInput): Promise<FeynmanEvaluationAssessment> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 90_000)
    let response: Response
    try {
      response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            {
              role: 'system',
              content: 'You are LECTOR AI. Return only JSON matching the requested evaluation schema.',
            },
            { role: 'user', content: buildFeynmanEvaluationPrompt(input) },
          ],
          temperature: 0.2,
          max_completion_tokens: 2048,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Groq evaluation timed out. Please try again.')
      }
      throw new Error('The Groq evaluation service could not be reached.')
    } finally {
      clearTimeout(timer)
    }

    if (!response.ok) {
      throw new Error(`Groq evaluation request failed (${response.status}).`)
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string | null } }>
    }
    const rawContent = payload.choices?.[0]?.message?.content ?? ''
    return parseFeynmanAssessment(rawContent)
  }
}
