import { env } from '../../config/env.js'
import { ApiError } from '../utils/api-error.js'
import { OpenAILLMProvider } from './openai-llm-provider.js'
import { GeminiLLMProvider } from './gemini-llm-provider.js'
import { GroqLLMProvider } from './groq-llm-provider.js'
import { getLLMSettings } from './llm-settings.js'
import { MockNotificationProvider } from './mock-notification-provider.js'
import { MockPaymentProvider } from './mock-payment-provider.js'
import { StripePaymentProvider } from './stripe-payment-provider.js'
import { createWhisperProvider } from './whisper-stt-provider.js'
import { createGroqSttProvider } from './groq-stt-provider.js'
import type { LLMProvider } from './llm-provider.js'
import type { NotificationProvider } from './notification-provider.js'
import type { PaymentProvider } from './payment-provider.js'
import type { STTProvider } from './stt-provider.js'

export function createLLMProvider(): LLMProvider {
  const settings = getLLMSettings()
  const provider = settings.provider

  if (provider === 'openai') {
    const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY
    if (!apiKey?.trim()) {
      throw new ApiError(503, 'EVALUATION_NOT_CONFIGURED', 'Answer evaluation is unavailable because OpenAI has not been configured. Ask the app administrator to configure it, then retry.')
    }
    return new OpenAILLMProvider(apiKey, env.OPENAI_BASE_URL, settings.model)
  }

  if (provider === 'gemini') {
    const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required for Gemini LLM provider')
    }
    return new GeminiLLMProvider(apiKey)
  }

  if (provider === 'groq') {
    const apiKey = env.GROQ_API_KEY || process.env.GROQ_API_KEY
    if (!apiKey?.trim()) {
      throw new Error('GROQ_API_KEY is required for Groq LLM provider')
    }
    return new GroqLLMProvider(apiKey, settings.model)
  }

  throw new Error(`Unsupported LLM provider "${provider}". Configured providers: openai, gemini, groq`)
}

export function createSTTProvider(): STTProvider {
  if (env.GROQ_API_KEY?.trim()) {
    return createGroqSttProvider()
  }

  switch (env.STT_PROVIDER) {
    case 'whisper':
      return createWhisperProvider()
    default:
      throw new Error(`Unsupported STT provider "${env.STT_PROVIDER}". Configured providers: whisper`)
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
  if (env.NODE_ENV === 'production' && env.PAYMENT_PROVIDER === 'mock') {
    throw new ApiError(503, 'PAYMENT_NOT_CONFIGURED', 'Production payments are not configured.')
  }
  switch (env.PAYMENT_PROVIDER) {
    case 'mock':
      return new MockPaymentProvider()
    case 'stripe':
      return new StripePaymentProvider()
    default:
      throw new Error(`Payment provider "${env.PAYMENT_PROVIDER}" not configured yet (Phase 6)`)
  }
}

export type {
  FeynmanEvaluationAssessment,
  FeynmanEvaluationResult,
  LLMProvider,
} from './llm-provider.js'
export type { STTProvider } from './stt-provider.js'
export type { NotificationProvider, NotificationPayload } from './notification-provider.js'
export type { PaymentProvider, CheckoutResult } from './payment-provider.js'
