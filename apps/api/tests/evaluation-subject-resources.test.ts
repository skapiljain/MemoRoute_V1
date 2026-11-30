import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Note } from '../src/models/Note.js'
import { StudyMaterial } from '../src/models/StudyMaterial.js'
import { buildApp } from '../src/app.js'
import { buildEvaluationEvidence } from '../src/modules/evaluations/evaluation-evidence.service.js'
import { fromPublicNoteId } from '../src/shared/utils/note-id.js'
import { fromPublicUserId } from '../src/shared/utils/user-id.js'
import { registerTestUser } from './helpers/auth.js'
import { createTestNote } from './helpers/notes.js'

describe('Subject resources in evaluation evidence', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    await app.close()
  })

  it('uses subject-level resources for matching topics and keeps them private per user', async () => {
    const owner = await registerTestUser(app, { email: 'evidence-owner@test.com' })
    const other = await registerTestUser(app, { email: 'evidence-other@test.com' })
    const ownerTopic = await createTestNote(app, owner, { title: 'Cell Structure', subject: 'Biology' })
    const otherTopic = await createTestNote(app, other, { title: 'Cell Structure', subject: 'Biology' })
    const content = 'Mitochondria produce ATP during cellular respiration in eukaryotic cells.'
    await StudyMaterial.create({
      userId: fromPublicUserId(owner.user.id),
      subject: 'Biology',
      title: 'Cell reference',
      originalName: 'cell-reference.txt',
      mimeType: 'text/plain',
      fileSizeBytes: Buffer.byteLength(content),
      content,
      contentTruncated: false,
      included: true,
      extractionMethod: 'text',
      sha256: createHash('sha256').update('biology:cell-reference').digest('hex'),
    })

    const ownerNote = await Note.findOne({ _id: fromPublicNoteId(ownerTopic.id), userId: fromPublicUserId(owner.user.id) })
    const otherNote = await Note.findOne({ _id: fromPublicNoteId(otherTopic.id), userId: fromPublicUserId(other.user.id) })
    expect(ownerNote).toBeTruthy()
    expect(otherNote).toBeTruthy()

    const ownerEvidence = await buildEvaluationEvidence(owner.user.id, ownerNote!, 'Explain ATP production in cellular respiration.')
    expect(ownerEvidence.sourcesUsed.map((source) => source.title)).toContain('Cell reference')

    const otherEvidence = await buildEvaluationEvidence(other.user.id, otherNote!, 'Explain ATP production in cellular respiration.')
    expect(otherEvidence.sourcesUsed.map((source) => source.title)).not.toContain('Cell reference')
  })
})
