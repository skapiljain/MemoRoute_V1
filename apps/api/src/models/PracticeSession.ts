import { Schema, model } from 'mongoose'
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  noteId: { type: Schema.Types.ObjectId, required: true },
  active: { type: Boolean, default: true },
  questions: { type: [Schema.Types.Mixed], required: true },
  responses: { type: Schema.Types.Mixed, default: () => ({}) },
  completedAt: Date,
  completionSummary: {
    type: new Schema({ title: String, subject: String, retentionScore: Number }, { _id: false }),
    default: undefined,
  },
  lockedUntil: Date,
}, { timestamps: true })
schema.index({ userId: 1, noteId: 1 }, { unique: true, partialFilterExpression: { active: true } })
schema.index({ userId: 1, completedAt: 1 })
export const PracticeSession = model('PracticeSession', schema)
