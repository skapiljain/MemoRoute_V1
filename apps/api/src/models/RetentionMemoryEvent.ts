import { Schema, model } from 'mongoose'
import { memoryStateSchema } from './Note.js'

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  noteId: { type: Schema.Types.ObjectId, required: true },
  eventKey: { type: String, required: true },
  at: { type: Date, required: true },
  kind: { type: String, enum: ['baseline', 'review', 'move', 'delete'], required: true },
  subject: { type: String, required: true },
  title: { type: String, required: true },
  state: { type: memoryStateSchema, required: true },
})
schema.index({ userId: 1, eventKey: 1 }, { unique: true })
schema.index({ userId: 1, at: 1, _id: 1 })
schema.index({ userId: 1, noteId: 1, at: -1 })
export const RetentionMemoryEvent = model('RetentionMemoryEvent', schema)
