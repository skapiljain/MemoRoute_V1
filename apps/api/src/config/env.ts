import { config as loadDotenv } from 'dotenv'
import { z } from 'zod'

loadDotenv()

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_VERSION: z.string().default('0.1.0'),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/lector'),
  CORS_ORIGINS: z.string().default('http://localhost:43123'),
  JWT_SECRET: z.string().min(8).default('dev-secret-change-in-production'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  DEMO_ACCOUNT_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  DEMO_ACCOUNT_PASSWORD: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().min(12).optional(),
  ),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().default('lector-audio'),
  S3_REGION: z.string().default('us-east-1'),
  LLM_PROVIDER: z.enum(['openai', 'gemini', 'groq', 'claude']).default('openai'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_PROVIDER: z.enum(['openai']).default('openai'),
  EMBEDDING_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  GEMINI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  GROQ_LLM_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
  GROQ_LLM_MODEL: z.string().default('openai/gpt-oss-20b'),
  GROQ_VISION_MODEL: z.string().default('qwen/qwen3.8-27b'),
  STT_PROVIDER: z.enum(['whisper']).default('whisper'),
  STT_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  WHISPER_MODEL: z.string().default('whisper-1'),
  STT_LANGUAGE: z.string().optional(),
  AUDIO_DIR: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_STT_MODEL: z.enum(['whisper-large-v3-turbo', 'whisper-large-v3']).default('whisper-large-v3-turbo'),
  GROQ_STT_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
  GROQ_STT_LANGUAGE: z.string().default('en'),
  GROQ_STT_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
  GROQ_STT_MAX_BYTES: z.coerce.number().int().positive().default(24 * 1024 * 1024),
  GROQ_STT_MAX_DURATION_SECONDS: z.coerce.number().int().positive().default(600),
  TRANSCRIPTION_RPM: z.coerce.number().int().positive().default(8),
  TRANSCRIPTION_DEMO_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  PAYMENT_PROVIDER: z.enum(['mock', 'stripe', 'razorpay']).default('mock'),
  FEATURE_VOICE_EVAL: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  FEATURE_BILLING: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  FLAG_TRANSCRIPT_CONFIRM: z.string().optional().transform((v) => v === 'true'),
  FLAG_TRANSCRIPT_CONFIRM_PERCENT: z.coerce.number().min(0).max(100).default(0),
  FLAG_CHUNKED_RAG: z.string().optional().transform((v) => v === 'true'),
  FLAG_CHUNKED_RAG_PERCENT: z.coerce.number().min(0).max(100).default(0),
  FLAG_GROUNDED_EVALUATOR: z.string().optional().transform((v) => v === 'true'),
  FLAG_GROUNDED_EVALUATOR_PERCENT: z.coerce.number().min(0).max(100).default(0),
  FLAG_CONCEPT_RETENTION: z.string().optional().transform((v) => v === 'true'),
  FLAG_CONCEPT_RETENTION_PERCENT: z.coerce.number().min(0).max(100).default(0),
  FLAG_ASYNC_PIPELINE: z.string().optional().transform((v) => v === 'true'),
  FLAG_ASYNC_PIPELINE_PERCENT: z.coerce.number().min(0).max(100).default(0),
  RUN_LIVE_TESTS: z.string().optional().transform((v) => v === 'true'),
  ENABLE_WORKERS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  NOTIFICATION_PROVIDER: z.enum(['mock', 'email']).default('mock'),
  AUDIO_STORAGE: z.enum(['local', 's3']).default('local'),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && (value.JWT_SECRET.length < 32 || value.JWT_SECRET === 'dev-secret-change-in-production')) {
    context.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Production requires a unique JWT_SECRET of at least 32 characters' })
  }
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',').map((o) => o.trim()),
  isDev: parsed.data.NODE_ENV === 'development',
  isProd: parsed.data.NODE_ENV === 'production',
}
