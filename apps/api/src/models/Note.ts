import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose'

const practiceQuestionSchema = new Schema(
  {
    id: { type: String, required: true },
    question: { type: String, required: true },
    score: { type: Number, min: 0, max: 10 },
    adopted: { type: Boolean, default: true },
    source: { type: String, enum: ['ai', 'user'], default: 'ai' },
    lastAnsweredAt: { type: Date },
  },
  { _id: false },
)

export const memoryStateSchema = new Schema({
  score: { type: Number, required: true, min: 0, max: 100 },
  anchorAt: { type: Date, required: true },
  halfLifeDays: { type: Number, required: true, min: 1 },
  source: { type: String, required: true },
  modelVersion: { type: String, required: true },
}, { _id: false })

const noteSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    icon: { type: String, default: 'file-text', trim: true },
    content: { type: String, required: true },
    lectorScore: { type: Number },
    practiceCount: { type: Number, default: 0 },
    lastPracticed: { type: Date },
    retentionHealth: { type: Number, default: 70, min: 0, max: 100 },
    memoryState: { type: memoryStateSchema, default: undefined },
    nextReviewDate: { type: Date },
    easinessFactor: { type: Number, default: 2.5 },
    interval: { type: Number, default: 0 },
    baseIntervalDays: { type: Number },
    schedulingPolicyVersion: { type: Number },
    reviewCompletedAt: { type: Date },
    lastCompletedSessionId: { type: String },
    repetition: { type: Number, default: 0 },
    practiceQuestions: { type: [practiceQuestionSchema], default: [] },
    embedding: { type: [Number], default: undefined, select: false },
    embeddingModel: { type: String, trim: true },
    embeddedAt: { type: Date },
  },
  { timestamps: true },
)

noteSchema.index({ userId: 1, nextReviewDate: 1 })
noteSchema.index({ userId: 1, subject: 1 })
noteSchema.index({ title: 'text', content: 'text' })

export type PracticeQuestion = InferSchemaType<typeof practiceQuestionSchema>
export type NoteFields = InferSchemaType<typeof noteSchema>
export type NoteDocument = HydratedDocument<NoteFields>

export const Note = model('Note', noteSchema)
