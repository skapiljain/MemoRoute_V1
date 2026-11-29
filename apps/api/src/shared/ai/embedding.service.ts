import { env } from '../../config/env.js'
import { cosineSimilarity } from '../utils/cosine-similarity.js'

const EMBEDDING_DIMENSIONS = 1536
const MAX_EMBEDDING_BATCH = 64

export function hasOpenAiEmbeddingConfig(): boolean {
  const rawEnabled = process.env.EMBEDDING_ENABLED
  const isEnabled = rawEnabled !== undefined ? rawEnabled === 'true' : env.EMBEDDING_ENABLED
  const apiKey = (process.env.OPENAI_API_KEY || env.OPENAI_API_KEY)?.trim()
  return isEnabled && Boolean(apiKey)
}

export function buildNoteEmbeddingText(title: string, subject: string, content: string): string {
  return `Subject: ${subject}\nTitle: ${title}\n\n${content}`.trim().slice(0, 8000)
}

async function openAiEmbedBatch(texts: string[]): Promise<number[][]> {
  const apiKey = (process.env.OPENAI_API_KEY || env.OPENAI_API_KEY)?.trim()
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required for semantic search embeddings')
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const model = process.env.OPENAI_EMBEDDING_MODEL || env.OPENAI_EMBEDDING_MODEL
  const results: number[][] = new Array(texts.length)

  for (let start = 0; start < texts.length; start += MAX_EMBEDDING_BATCH) {
    const batch = texts.slice(start, start + MAX_EMBEDDING_BATCH)
    const response = await fetch(`${baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: batch,
      }),
      signal: AbortSignal.timeout(30_000),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Embedding request failed (${response.status}): ${errorText}`)
    }

    const payload = (await response.json()) as {
      data?: Array<{ index?: number; embedding?: number[] }>
    }

    const items = payload.data ?? []
    if (items.length !== batch.length) {
      throw new Error('Embedding API returned an unexpected number of vectors')
    }

    items.forEach((item, fallbackIndex) => {
      const targetIndex = typeof item.index === 'number' ? item.index : fallbackIndex
      if (!item.embedding?.length) {
        throw new Error('Embedding API returned an empty vector')
      }
      results[start + targetIndex] = item.embedding
    })
  }

  return results
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []
  if (!hasOpenAiEmbeddingConfig()) {
    return texts.map(() => new Array(EMBEDDING_DIMENSIONS).fill(0))
  }

  const nonEmptyIndices: number[] = []
  const nonEmptyTexts: string[] = []
  const output: number[][] = texts.map(() => new Array(EMBEDDING_DIMENSIONS).fill(0))

  texts.forEach((text, index) => {
    const trimmed = text.trim()
    if (trimmed) {
      nonEmptyIndices.push(index)
      nonEmptyTexts.push(trimmed.slice(0, 8000))
    }
  })

  if (nonEmptyTexts.length === 0) {
    return output
  }

  const vectors = await openAiEmbedBatch(nonEmptyTexts)
  nonEmptyIndices.forEach((originalIndex, vectorIndex) => {
    output[originalIndex] = vectors[vectorIndex]!
  })

  return output
}

export async function embedText(text: string): Promise<number[]> {
  const trimmed = text.trim()
  if (!trimmed || !hasOpenAiEmbeddingConfig()) {
    return new Array(EMBEDDING_DIMENSIONS).fill(0)
  }

  const [vector] = await embedTexts([trimmed])
  return vector ?? new Array(EMBEDDING_DIMENSIONS).fill(0)
}

export function rankBySimilarity<T extends { embedding?: number[] | null }>(
  items: T[],
  queryEmbedding: number[],
  minScore = 0.25,
): Array<T & { similarity: number }> {
  return items
    .map((item) => ({
      ...item,
      similarity: item.embedding?.length ? cosineSimilarity(queryEmbedding, item.embedding) : 0,
    }))
    .filter((item) => item.similarity >= minScore)
    .sort((a, b) => b.similarity - a.similarity)
}
