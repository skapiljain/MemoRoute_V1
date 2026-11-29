import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose'

export type KnowledgeNodeKind = 'subject' | 'note' | 'concept'
export type MasteryState = 'weak' | 'learning' | 'strong' | 'overdue'

const knowledgeNodeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    nodeKey: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['subject', 'note', 'concept'],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note' },
    retentionScore: { type: Number, required: true, min: 0, max: 100, default: 70 },
    lastLectorScore: { type: Number, min: 0, max: 10 },
    semanticAlignment: { type: Number, min: 0, max: 1 },
    masteryState: {
      type: String,
      enum: ['weak', 'learning', 'strong', 'overdue'],
      required: true,
      default: 'learning',
    },
    practiceCount: { type: Number, required: true, min: 0, default: 0 },
    covered: { type: Boolean },
    misconceptions: { type: [String], default: [] },
    nextReviewDate: { type: Date },
    lastEvaluatedAt: { type: Date },
  },
  { timestamps: true },
)

knowledgeNodeSchema.index({ userId: 1, nodeKey: 1 }, { unique: true })
knowledgeNodeSchema.index({ userId: 1, subject: 1, kind: 1 })

export type KnowledgeNodeFields = InferSchemaType<typeof knowledgeNodeSchema>
export type KnowledgeNodeDocument = HydratedDocument<KnowledgeNodeFields>

export const KnowledgeNode = model('KnowledgeNode', knowledgeNodeSchema)
