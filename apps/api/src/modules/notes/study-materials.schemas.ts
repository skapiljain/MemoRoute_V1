import { z } from 'zod'

export const createTextMaterialSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(100_000),
})

export const updateMaterialSchema = z.object({
  included: z.boolean(),
})

export type CreateTextMaterialBody = z.infer<typeof createTextMaterialSchema>
export type UpdateMaterialBody = z.infer<typeof updateMaterialSchema>

export interface StudyMaterialResponse {
  id: string
  title: string
  originalName: string
  mimeType: string
  fileSizeBytes: number
  hasOriginalFile: boolean
  contentLength: number
  isTruncated: boolean
  preview: string
  included: boolean
  extractionMethod: 'text' | 'docx' | 'pdf-text' | 'vision'
  createdAt: string
}

export interface StudyMaterialDetailResponse extends StudyMaterialResponse {
  content: string
}
