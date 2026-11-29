import { env } from '../../config/env.js'
import { OpenAILLMProvider } from './openai-llm-provider.js'
import { GeminiLLMProvider } from './gemini-llm-provider.js'
import { MockNotificationProvider } from './mock-notification-provider.js'
import { MockLLMProvider } from './mock-llm-provider.js'
import { MockSTTProvider } from './mock-stt-provider.js'
import { MockPaymentProvider } from './mock-payment-provider.js'
import { StripePaymentProvider } from './stripe-payment-provider.js'
import { createWhisperProvider } from './whisper-stt-provider.js'
import { createGroqSttProvider } from './groq-stt-provider.js'
import type { LLMProvider } from './llm-provider.js'
import type { NotificationProvider } from './notification-provider.js'
import type { PaymentProvider } from './payment-provider.js'
import type { STTProvider } from './stt-provider.js'

export function createLLMProvider(): LLMProvider {
  const provider = env.LLM_PROVIDER

  if (provider === 'mock') return new MockLLMProvider()

  if (provider === 'openai') {
    const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is required for OpenAI LLM provider')
    }
    return new OpenAILLMProvider(apiKey, env.OPENAI_BASE_URL, env.OPENAI_MODEL)
  }

  if (provider === 'gemini') {
    const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required for Gemini LLM provider')
    }
    return new GeminiLLMProvider(apiKey)
  }

  throw new Error(`Unsupported LLM provider "${provider}". Configured providers: openai, gemini`)
}

export function createSTTProvider(): STTProvider {
  if (env.STT_PROVIDER === 'mock') return new MockSTTProvider()
  if (env.GROQ_API_KEY?.trim()) {
    return createGroqSttProvider()
  }

  switch (env.STT_PROVIDER) {
    case 'whisper':
      return createWhisperProvider()
    default:
      throw new Error(`Unsupported STT provider "${env.STT_PROVIDER}". Configured providers: whisper, mock`)
  }
}

export function createNotificationProvider(): NotificationProvider {
  switch (env.NOTIFICATION_PROVIDER) {
    case 'mock':
      return new MockNotificationProvider()
    default:
      throw new Error(`Notification provider "${env.NOTIFICATION_PROVIDER}" not configured yet (Phase 8)`)
  }
}

export function createPaymentProvider(): PaymentProvider {
  switch (env.PAYMENT_PROVIDER) {
    case 'mock':
      return new MockPaymentProvider()
    case 'stripe':
      return new StripePaymentProvider()
    default:
      throw new Error(`Payment provider "${env.PAYMENT_PROVIDER}" not configured yet (Phase 6)`)
  }
}

export type { LLMProvider, FeynmanEvaluationResult } from './llm-provider.js'
export type { STTProvider } from './stt-provider.js'
export type { NotificationProvider, NotificationPayload } from './notification-provider.js'
export type { PaymentProvider, CheckoutResult } from './payment-provider.js'
