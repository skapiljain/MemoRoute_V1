import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose'

export type KnowledgeEdgeKind = 'contains' | 'semantic_link'

const knowledgeEdgeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    edgeKey: { type: String, required: true, trim: true },
    fromKey: { type: String, required: true, trim: true },
    toKey: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['contains', 'semantic_link'],
      required: true,
    },
    weight: { type: Number, required: true, min: 0, max: 1, default: 1 },
  },
  { timestamps: true },
)

knowledgeEdgeSchema.index({ userId: 1, edgeKey: 1 }, { unique: true })
knowledgeEdgeSchema.index({ userId: 1, subject: 1 })

export type KnowledgeEdgeFields = InferSchemaType<typeof knowledgeEdgeSchema>
export type KnowledgeEdgeDocument = HydratedDocument<KnowledgeEdgeFields>

export const KnowledgeEdge = model('KnowledgeEdge', knowledgeEdgeSchema)
