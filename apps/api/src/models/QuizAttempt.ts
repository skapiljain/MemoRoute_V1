import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

const quizAttemptSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    questionId: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    mode: { type: String, enum: ['text', 'speech'], default: 'text' },
    questionType: { type: String, required: true },
    difficulty: { type: String, required: true },
    correctness: { type: Number, min: 0, max: 100, required: true },
    completeness: { type: Number, min: 0, max: 100, required: true },
    clarity: { type: Number, min: 0, max: 100, required: true },
    retentionScore: { type: Number, min: 0, max: 100, required: true },
    feedback: { type: String, required: true },
    missingPoints: { type: [String], default: [] },
    wrongPoints: { type: [String], default: [] },
    suggestedImprovement: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

quizAttemptSchema.index({ userId: 1, noteId: 1, createdAt: -1 })

export type QuizAttemptDocument = InferSchemaType<typeof quizAttemptSchema> & {
  _id: Types.ObjectId
  createdAt: Date
}

export const QuizAttempt = model('QuizAttempt', quizAttemptSchema)
