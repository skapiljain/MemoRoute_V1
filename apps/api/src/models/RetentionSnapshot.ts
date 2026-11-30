import { Schema, model } from 'mongoose'
const subject = new Schema({ name: String, score: { type: Number, default: null }, rated: Number, total: Number }, { _id: false })
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true }, eventKey: { type: String, required: true },
  at: { type: Date, required: true }, reason: { type: String, required: true },
  overall: { type: Number, default: null }, rated: Number, total: Number, subjects: [subject],
})
schema.index({ userId: 1, eventKey: 1 }, { unique: true })
schema.index({ userId: 1, at: 1 })
export const RetentionSnapshot = model('RetentionSnapshot', schema)
