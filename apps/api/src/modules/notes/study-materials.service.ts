import { Subject } from '../../models/Subject.js'
import { createHash } from 'node:crypto'
import { Types } from 'mongoose'
import { Note } from '../../models/Note.js'
import { StudyMaterial } from '../../models/StudyMaterial.js'
import { deleteAudioFile, readAudioFile, saveStudyResourceFile } from '../../shared/storage/audio-storage.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { fromPublicNoteId } from '../../shared/utils/note-id.js'
import { fromPublicResourceId } from '../../shared/utils/resource-id.js'
import { fromPublicUserId } from '../../shared/utils/user-id.js'
import { extractStudyMaterial } from './study-materials.extraction.js'
import type { CreateTextMaterialBody, UpdateMaterialBody } from './study-materials.schemas.js'
import { serializeStudyMaterial, serializeStudyMaterialDetail } from './study-materials.serializer.js'

const MAX_RESOURCE_COUNT_PER_NOTE = 10
const MAX_RESOURCE_TEXT_PER_NOTE = 500_000
const MAX_SUBJECT_RESOURCE_COUNT = 50
const MAX_SUBJECT_RESOURCE_TEXT = 2_000_000

function resourceFileExtension(originalName: string): string {
  const extension = originalName.split('.').pop()?.toLowerCase() ?? ''
  return /^[a-z0-9]{1,10}$/.test(extension) ? extension : 'bin'
}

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
  if (existing) {
    if (!existing.storageKey) {
      existing.storageKey = await saveStudyResourceFile(
        userId,
        existing._id.toString(),
        buffer,
        resourceFileExtension(originalName),
        extracted.mimeType,
      )
      await existing.save()
    }
    return serializeStudyMaterialDetail(existing)
  }

  await assertResourceCapacity(userId, noteId, extracted.content.length)

  const resourceId = new Types.ObjectId()
  const storageKey = await saveStudyResourceFile(
    userId,
    resourceId.toString(),
    buffer,
    resourceFileExtension(originalName),
    extracted.mimeType,
  )
  let material
  try {
    material = await StudyMaterial.create({
      _id: resourceId,
      userId: fromPublicUserId(userId),
      noteId: note._id,
      subject: note.subject,
      title: originalName.replace(/\.[^/.]+$/, '').slice(0, 200),
      originalName: originalName.slice(0, 255),
      storageKey,
      mimeType: extracted.mimeType,
      fileSizeBytes: buffer.length,
      content: extracted.content,
      contentTruncated: extracted.contentTruncated,
      included: true,
      extractionMethod: extracted.extractionMethod,
      sha256: extracted.sha256,
    })
  } catch (error) {
    await deleteAudioFile(storageKey).catch(() => {})
    throw error
  }
  return serializeStudyMaterialDetail(material)
}

async function assertSubjectExists(userId: string, subject: string): Promise<string> {
  const normalized = subject.trim()
  if (!normalized) throw new ApiError(400, 'INVALID_SUBJECT', 'Choose a subject for this resource.')
  const owner = fromPublicUserId(userId)
  const [note, material] = await Promise.all([
    Note.exists({ userId: owner, subject: normalized }),
    StudyMaterial.exists({ userId: owner, subject: normalized }),
  ])
  const registered = await Subject.exists({ userId: owner, name: normalized })
  if (!note && !material && !registered) throw new ApiError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.')
  return normalized
}

export async function listSubjectStudyMaterials(userId: string, subject: string) {
  const normalized = await assertSubjectExists(userId, subject)
  const materials = await StudyMaterial.find({
    userId: fromPublicUserId(userId),
    subject: normalized,
  }).sort({ createdAt: -1 })
  return materials.map(serializeStudyMaterial)
}

export async function uploadSubjectStudyMaterial(
  userId: string,
  subject: string,
  originalName: string,
  declaredMimeType: string,
  buffer: Buffer,
) {
  const normalizedSubject = await assertSubjectExists(userId, subject)
  const extracted = await extractStudyMaterial(originalName, declaredMimeType, buffer)
  const scopedHash = createHash('sha256')
    .update(`${normalizedSubject}:${extracted.sha256}`)
    .digest('hex')
  const scope = { userId: fromPublicUserId(userId), subject: normalizedSubject, noteId: { $exists: false } }
  const existing = await StudyMaterial.findOne({ ...scope, sha256: scopedHash })
  if (existing) return serializeStudyMaterialDetail(existing)

  const [count, total] = await Promise.all([
    StudyMaterial.countDocuments({ userId: scope.userId, subject: normalizedSubject }),
    StudyMaterial.aggregate<{ totalCharacters: number }>([
      { $match: { userId: scope.userId, subject: normalizedSubject } },
      { $group: { _id: null, totalCharacters: { $sum: { $strLenCP: '$content' } } } },
    ]),
  ])
  if (count >= MAX_SUBJECT_RESOURCE_COUNT) {
    throw new ApiError(413, 'RESOURCE_COUNT_LIMIT', `A subject can have up to ${MAX_SUBJECT_RESOURCE_COUNT} study resources.`)
  }
  if ((total[0]?.totalCharacters ?? 0) + extracted.content.length > MAX_SUBJECT_RESOURCE_TEXT) {
    throw new ApiError(413, 'RESOURCE_STORAGE_LIMIT', 'This subject has reached its study material limit.')
  }

  const resourceId = new Types.ObjectId()
  const storageKey = await saveStudyResourceFile(
    userId,
    resourceId.toString(),
    buffer,
    resourceFileExtension(originalName),
    extracted.mimeType,
  )
  try {
    const material = await StudyMaterial.create({
      _id: resourceId,
      userId: scope.userId,
      subject: normalizedSubject,
      title: originalName.replace(/\.[^/.]+$/, '').slice(0, 200),
      originalName: originalName.slice(0, 255),
      storageKey,
      mimeType: extracted.mimeType,
      fileSizeBytes: buffer.length,
      content: extracted.content,
      contentTruncated: extracted.contentTruncated,
      included: true,
      extractionMethod: extracted.extractionMethod,
      sha256: scopedHash,
    })
    return serializeStudyMaterialDetail(material)
  } catch (error) {
    await deleteAudioFile(storageKey).catch(() => {})
    throw error
  }
}

export async function readSubjectStudyMaterialFile(userId: string, subject: string, resourceId: string) {
  const normalized = await assertSubjectExists(userId, subject)
  const material = await StudyMaterial.findOne({
    _id: fromPublicResourceId(resourceId),
    userId: fromPublicUserId(userId),
    subject: normalized,
  })
  if (!material) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Study material not found')
  if (!material.storageKey) {
    const textName = `${material.title.replace(/[\\/\r\n]/g, '_') || 'study-resource'}.txt`
    return {
      buffer: Buffer.from(material.content, 'utf8'),
      mimeType: 'text/plain',
      originalName: textName,
    }
  }
  const file = await readAudioFile(material.storageKey)
  return { ...file, mimeType: material.mimeType, originalName: material.originalName }
}

export async function deleteSubjectStudyMaterial(userId: string, subject: string, resourceId: string) {
  const normalized = await assertSubjectExists(userId, subject)
  const material = await StudyMaterial.findOne({
    _id: fromPublicResourceId(resourceId),
    userId: fromPublicUserId(userId),
    subject: normalized,
  })
  if (!material) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Study material not found')
  const storageKey = material.storageKey
  await material.deleteOne()
  if (storageKey) await deleteAudioFile(storageKey)
  return { success: true, deletedId: resourceId }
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
  const storageKey = material.storageKey
  await material.deleteOne()
  if (storageKey) await deleteAudioFile(storageKey)
  return { success: true, deletedId: resourceId }
}
