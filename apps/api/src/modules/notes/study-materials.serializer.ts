import type { StudyMaterialDocument } from '../../models/StudyMaterial.js'
import { toPublicResourceId } from '../../shared/utils/resource-id.js'
import type { StudyMaterialDetailResponse, StudyMaterialResponse } from './study-materials.schemas.js'

export function serializeStudyMaterial(material: StudyMaterialDocument): StudyMaterialResponse {
  return {
    id: toPublicResourceId(material._id),
    title: material.title,
    originalName: material.originalName,
    mimeType: material.mimeType,
    fileSizeBytes: material.fileSizeBytes,
    hasOriginalFile: Boolean(material.storageKey),
    contentLength: material.content.length,
    isTruncated: material.contentTruncated ?? false,
    preview: material.content.slice(0, 1200),
    included: material.included,
    extractionMethod: material.extractionMethod,
    createdAt: material.createdAt.toISOString(),
  }
}

export function serializeStudyMaterialDetail(material: StudyMaterialDocument): StudyMaterialDetailResponse {
  return {
    ...serializeStudyMaterial(material),
    content: material.content,
  }
}
