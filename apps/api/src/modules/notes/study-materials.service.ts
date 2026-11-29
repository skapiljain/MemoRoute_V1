import { createHash } from 'node:crypto'
import { Note } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicNoteId } from '../../shared/utils/note-id.js'
import { fromPublicResourceId } from '../../shared/utils/resource-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { extractStudyMaterial } from './study-materials.extraction.js'
import type { CreateTextMaterialBody, UpdateMaterialBody } from './study-materials.schemas.js'
import { serializeStudyMaterial, serializeStudyMaterialDetail } from './study-materials.serializer.js'

const MAX_RESOURCE_COUNT_PER_NOTE = 10
const MAX_RESOURCE_TEXT_PER_NOTE = 500_000

async function assertResourceCapacity(userId: string, noteId: string, additionalCharacters: number) {
  const scope = {
    userId: fromPublicUserId(userId),
    noteId: fromPublicNoteId(noteId),
  }
  const [resourceCount, sizeResult] = await Promise.all([
    StudyMaterial.countDocuments(scope),
    StudyMaterial.aggregate<{ totalCharacters: number }>([
      { $match: scope },
      { $group: { _id: null, totalCharacters: { $sum: { $strLenCP: '$content' } } } },
    ]),
  ])
  if (resourceCount >= MAX_RESOURCE_COUNT_PER_NOTE) {
    throw new ApiError(413, 'RESOURCE_COUNT_LIMIT', `A topic can have up to ${MAX_RESOURCE_COUNT_PER_NOTE} study resources.`)
  }
  if ((sizeResult[0]?.totalCharacters ?? 0) + additionalCharacters > MAX_RESOURCE_TEXT_PER_NOTE) {
    throw new ApiError(413, 'RESOURCE_STORAGE_LIMIT', 'This topic has reached its 500,000-character study material limit.')
  }
}

async function findOwnedNote(userId: string, noteId: string) {
  const note = await Note.findOne({
    _id: fromPublicNoteId(noteId),
    userId: fromPublicUserId(userId),
  })
  if (!note) throw new ApiError(404, 'NOTE_NOT_FOUND', `Note with id ${noteId} not found`)
  return note
}

async function findOwnedMaterial(userId: string, noteId: string, resourceId: string) {
  const material = await StudyMaterial.findOne({
    _id: fromPublicResourceId(resourceId),
    noteId: fromPublicNoteId(noteId),
    userId: fromPublicUserId(userId),
  })
  if (!material) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Study material not found')
  return material
}

export async function listStudyMaterials(userId: string, noteId: string) {
  await findOwnedNote(userId, noteId)
  const materials = await StudyMaterial.find({
    userId: fromPublicUserId(userId),
    noteId: fromPublicNoteId(noteId),
  }).sort({ createdAt: -1 })
  return materials.map(serializeStudyMaterial)
}

export async function uploadStudyMaterial(
  userId: string,
  noteId: string,
  originalName: string,
  declaredMimeType: string,
  buffer: Buffer,
) {
  const note = await findOwnedNote(userId, noteId)
  const extracted = await extractStudyMaterial(originalName, declaredMimeType, buffer)
  const existing = await StudyMaterial.findOne({
    userId: fromPublicUserId(userId),
    noteId: note._id,
    sha256: extracted.sha256,
  })
  if (existing) return serializeStudyMaterialDetail(existing)

  await assertResourceCapacity(userId, noteId, extracted.content.length)

  const material = await StudyMaterial.create({
    userId: fromPublicUserId(userId),
    noteId: note._id,
    subject: note.subject,
    title: originalName.replace(/\.[^/.]+$/, '').slice(0, 200),
    originalName: originalName.slice(0, 255),
    mimeType: extracted.mimeType,
    fileSizeBytes: buffer.length,
    content: extracted.content,
    contentTruncated: extracted.contentTruncated,
    included: true,
    extractionMethod: extracted.extractionMethod,
    sha256: extracted.sha256,
  })
  return serializeStudyMaterialDetail(material)
}

export async function createTextStudyMaterial(userId: string, noteId: string, input: CreateTextMaterialBody) {
  const note = await findOwnedNote(userId, noteId)
  const content = input.content.trim()
  await assertResourceCapacity(userId, noteId, content.length)
  const material = await StudyMaterial.create({
    userId: fromPublicUserId(userId),
    noteId: note._id,
    subject: note.subject,
    title: input.title,
    originalName: input.title,
    mimeType: 'text/plain',
    fileSizeBytes: Buffer.byteLength(content, 'utf8'),
    content,
    contentTruncated: false,
    included: true,
    extractionMethod: 'text',
    sha256: createHash('sha256').update(content).digest('hex'),
  })
  return serializeStudyMaterialDetail(material)
}

export async function updateStudyMaterial(
  userId: string,
  noteId: string,
  resourceId: string,
  updates: UpdateMaterialBody,
) {
  const material = await findOwnedMaterial(userId, noteId, resourceId)
  material.included = updates.included
  await material.save()
  return serializeStudyMaterial(material)
}

export async function getStudyMaterial(userId: string, noteId: string, resourceId: string) {
  const material = await findOwnedMaterial(userId, noteId, resourceId)
  return serializeStudyMaterialDetail(material)
}

export async function deleteStudyMaterial(userId: string, noteId: string, resourceId: string) {
  const material = await findOwnedMaterial(userId, noteId, resourceId)
  await material.deleteOne()
  return { success: true, deletedId: resourceId }
}
