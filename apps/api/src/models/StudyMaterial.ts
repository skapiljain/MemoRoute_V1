import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose'

const chunkEmbeddingSchema = new Schema(
  {
    chunk: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true },
    embedding: { type: [Number], required: true },
  },
  { _id: false },
)

const studyMaterialSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', index: true },
    subject: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    storageKey: { type: String, trim: true },
    mimeType: { type: String, required: true, trim: true },
    fileSizeBytes: { type: Number, required: true, min: 0 },
    content: { type: String, required: true },
    contentTruncated: { type: Boolean, default: false },
    included: { type: Boolean, default: true, index: true },
    extractionMethod: {
      type: String,
      enum: ['text', 'docx', 'pdf-text', 'vision'],
      required: true,
    },
    sha256: { type: String, required: true },
    chunkEmbeddings: { type: [chunkEmbeddingSchema], default: undefined, select: false },
  },
  { timestamps: true },
)

studyMaterialSchema.index({ userId: 1, noteId: 1, createdAt: -1 })
studyMaterialSchema.index({ userId: 1, noteId: 1, sha256: 1 }, { unique: true })
studyMaterialSchema.index({ userId: 1, subject: 1, createdAt: -1 })

export type StudyMaterialFields = InferSchemaType<typeof studyMaterialSchema>
export type StudyMaterialDocument = HydratedDocument<StudyMaterialFields>

export const StudyMaterial = model('StudyMaterial', studyMaterialSchema)
