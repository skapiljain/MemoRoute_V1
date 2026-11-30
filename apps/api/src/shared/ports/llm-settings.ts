import { env } from '../../config/env.js'

export type LLMProviderId = 'openai' | 'gemini' | 'groq' | 'claude'

export interface LLMSettings {
  provider: LLMProviderId
  model: string
}

export function getLLMSettings(): LLMSettings {
  const provider = env.LLM_PROVIDER

  switch (provider) {
    case 'openai': return { provider, model: env.OPENAI_MODEL || 'gpt-4o-mini' }
    case 'gemini': return { provider, model: 'gemini-1.5-flash' }
    case 'groq': return { provider, model: env.GROQ_LLM_MODEL }
    case 'claude': return { provider, model: 'not-configured' }
  }
}
