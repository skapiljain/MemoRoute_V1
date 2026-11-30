import type { FeynmanEvaluationAssessment, FeynmanEvaluationInput, LLMProvider } from './llm-provider.js'
import { buildFeynmanEvaluationPrompt, feynmanResponseSchema, parseFeynmanAssessment } from './feynman-evaluation.js'
import { ApiError } from '../utils/api-error.js'

export class OpenAILLMProvider implements LLMProvider {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = 'https://api.openai.com/v1',
    private readonly model = 'gpt-4o-mini',
  ) {}

  async evaluateFeynman(input: FeynmanEvaluationInput): Promise<FeynmanEvaluationAssessment> {
    try {
      const response = await fetch(`${(this.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: 'You are LECTOR AI. Evaluate the answer using the supplied question and sources.' },
            { role: 'user', content: buildFeynmanEvaluationPrompt(input) },
          ],
          temperature: 0.2,
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'feynman_assessment', strict: true, schema: feynmanResponseSchema },
          },
        }),
        signal: AbortSignal.timeout(60_000),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: { code?: string } }
        if (response.status === 401 || response.status === 403) {
          throw new ApiError(503, 'OPENAI_AUTH_ERROR', 'OpenAI rejected the configured API key. Update OPENAI_API_KEY on the server and try again.')
        }
        if (response.status === 429) {
          throw new ApiError(429, 'OPENAI_LIMIT', body.error?.code === 'insufficient_quota'
            ? 'The OpenAI account has no available API credit. Check OpenAI billing before retrying.'
            : 'OpenAI is receiving too many requests. Please wait a moment and try again.')
        }
        throw new ApiError(502, 'OPENAI_UNAVAILABLE', 'OpenAI could not evaluate this answer. Please try again; if it continues, check the server model configuration.')
      }

      const data = await response.json() as {
        choices?: Array<{ message?: { content?: string; refusal?: string }; finish_reason?: string }>
      }
      const choice = data.choices?.[0]
      if (choice?.message?.refusal) {
        throw new ApiError(422, 'EVALUATION_REFUSED', 'This answer could not be evaluated. Please revise it and try again.')
      }
      try {
        if (choice?.finish_reason === 'length') throw new Error('Incomplete response')
        return parseFeynmanAssessment(choice?.message?.content ?? '')
      } catch {
        throw new ApiError(502, 'EVALUATION_INVALID_RESPONSE', 'OpenAI returned an incomplete evaluation. Your answer is still here; please try again.')
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)) {
        throw new ApiError(504, 'EVALUATION_TIMEOUT', 'OpenAI evaluation timed out. Your answer is still here; please try again.')
      }
      throw new ApiError(502, 'OPENAI_UNREACHABLE', 'The server could not reach OpenAI. Please try again in a moment.')
    }
  }
}
