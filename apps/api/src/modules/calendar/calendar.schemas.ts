import { z } from 'zod'

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').refine(value => {
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Invalid calendar date')

export const updateSettingsBodySchema = z.object({
  timeZone: z.string().max(100).refine(value => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false } }, 'Invalid timezone').optional(),
  studyMode: z.enum(['exam', 'skill']).optional(),
  examTargetDate: z.union([dateStringSchema, z.literal('')]).optional(),
  examTitle: z.string().trim().max(200).optional(),
})

export const createImportantDateBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  date: dateStringSchema,
  subject: z.string().trim().min(1).max(120),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  description: z.string().trim().max(500).optional(),
})

export const updateImportantDateBodySchema = createImportantDateBodySchema.omit({ priority: true }).partial().extend({
  priority: z.enum(['high', 'medium', 'low']).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided' },
)

export const listImportantDatesQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
})

export const revisionsQuerySchema = z.object({ from: dateStringSchema.optional(), to: dateStringSchema.optional(), subject: z.string().trim().min(1).max(120).optional() }).refine(q => !q.from || !q.to || (q.from <= q.to && new Date(q.to).getTime() - new Date(q.from).getTime() <= 366 * 86400000), 'Date range must be ordered and at most 366 days')
export type RevisionsQuery = z.infer<typeof revisionsQuerySchema>

export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>
export type CreateImportantDateBody = z.infer<typeof createImportantDateBodySchema>
export type UpdateImportantDateBody = z.infer<typeof updateImportantDateBodySchema>
export type ListImportantDatesQuery = z.infer<typeof listImportantDatesQuerySchema>

export interface CalendarSettingsResponse {
  timeZone: string
  timeZoneConfigured: boolean
  studyMode: 'exam' | 'skill'
  examTargetDate?: string
  examTitle?: string
}

export interface ImportantDateResponse {
  id: string
  title: string
  date: string
  subject: string
  priority: 'high' | 'medium' | 'low'
  description?: string
}
