import { env } from '../../config/env.js'

export type LLMProviderId = 'openai' | 'gemini' | 'groq' | 'claude'

export interface LLMSettings {
  provider: LLMProviderId
  model: string
}

export function getLLMSettings(): LLMSettings {
  let provider = env.LLM_PROVIDER

  // The existing project has historically defaulted to OpenAI. If a user has
  // configured only the Groq key (commonly for voice), use Groq for evaluation too.
  if (
    provider === 'openai' &&
    !(env.OPENAI_API_KEY || process.env.OPENAI_API_KEY)?.trim() &&
    env.GROQ_API_KEY?.trim()
  ) {
    provider = 'groq'
  }

  switch (provider) {
    case 'openai': return { provider, model: env.OPENAI_MODEL || 'gpt-4o-mini' }
    case 'gemini': return { provider, model: 'gemini-1.5-flash' }
    case 'groq': return { provider, model: env.GROQ_LLM_MODEL }
    case 'claude': return { provider, model: 'not-configured' }
  }
}
