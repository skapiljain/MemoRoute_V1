import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpenAILLMProvider } from '../src/shared/ports/openai-llm-provider.js'
import { getLLMSettings } from '../src/shared/ports/llm-settings.js'
import * as ports from '../src/shared/ports/index.js'
import { GroqSttProvider } from '../src/shared/ports/groq-stt-provider.js'
import { env } from '../src/config/env.js'

const input = { topic: 'Cells', question: 'What does a membrane do?', sourceContent: 'Membranes control movement into and out of cells.', userExplanation: 'Blah, blah, blah.' }
const assessment = { correctness: 0, clarity: 0, completeness: 0, feedback: { strengths: [], missingConcepts: ['Membrane function'], improvementTip: 'Explain what the membrane controls.' }, subConcepts: [{ name: 'Membrane function', covered: false, score: 0 }], misconceptions: [], nextPrompt: 'What enters a cell through its membrane?' }

afterEach(() => { vi.unstubAllGlobals() })

describe('OpenAI evaluation contract and errors', () => {
  it('requests strict structured output and accepts an irrelevant answer with no strengths', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(assessment) } }] })))
    vi.stubGlobal('fetch', fetchMock)
    const result = await new OpenAILLMProvider('private-test-key').evaluateFeynman(input)
    expect(result.feedback.strengths).toEqual([])
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('https://api.openai.com/v1/chat/completions')
    const body = JSON.parse(call[1].body as string)
    expect(body.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } })
    expect(body.messages[1].content).toContain(input.question)
  })

  it('returns useful safe errors for provider failures and malformed assessments', async () => {
    const provider = new OpenAILLMProvider('private-test-key')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'insufficient_quota', message: 'secret provider details' } }), { status: 429 })))
    await expect(provider.evaluateFeynman(input)).rejects.toMatchObject({ statusCode: 429, code: 'OPENAI_LIMIT' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('private-test-key', { status: 401 })))
    await expect(provider.evaluateFeynman(input)).rejects.toMatchObject({ statusCode: 503, code: 'OPENAI_AUTH_ERROR' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }))))
    await expect(provider.evaluateFeynman(input)).rejects.toMatchObject({ statusCode: 502, code: 'EVALUATION_INVALID_RESPONSE' })
  })

  it('reports a missing OpenAI key while preserving Groq transcription', () => {
    const oldKey = env.OPENAI_API_KEY
    const oldProcessKey = process.env.OPENAI_API_KEY
    vi.mocked(ports.createLLMProvider).mockRestore()
    vi.mocked(ports.createSTTProvider).mockRestore()
    try {
      env.OPENAI_API_KEY = undefined
      delete process.env.OPENAI_API_KEY
      expect(() => ports.createLLMProvider()).toThrow(expect.objectContaining({ statusCode: 503, code: 'EVALUATION_NOT_CONFIGURED' }))
      expect(ports.createSTTProvider()).toBeInstanceOf(GroqSttProvider)
    } finally {
      env.OPENAI_API_KEY = oldKey
      if (oldProcessKey === undefined) delete process.env.OPENAI_API_KEY
      else process.env.OPENAI_API_KEY = oldProcessKey
    }
  })

  it('does not switch evaluation to Groq when the OpenAI key is absent', () => {
    const old = { provider: env.LLM_PROVIDER, openai: env.OPENAI_API_KEY, groq: env.GROQ_API_KEY }
    try {
      env.LLM_PROVIDER = 'openai'
      env.OPENAI_API_KEY = undefined
      env.GROQ_API_KEY = 'configured-for-transcription'
      expect(getLLMSettings().provider).toBe('openai')
    } finally {
      env.LLM_PROVIDER = old.provider
      env.OPENAI_API_KEY = old.openai
      env.GROQ_API_KEY = old.groq
    }
  })
})
