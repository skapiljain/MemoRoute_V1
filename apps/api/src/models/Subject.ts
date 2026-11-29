import { Schema, model } from 'mongoose'
const schema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true }, name: { type: String, required: true, trim: true, maxlength: 120 } }, { timestamps: true })
schema.index({ userId: 1, name: 1 }, { unique: true })
export const Subject = model('Subject', schema)
