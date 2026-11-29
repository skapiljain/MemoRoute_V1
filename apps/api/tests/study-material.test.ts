import { describe, expect, it } from 'vitest'
import { extractStudyMaterial } from '../src/shared/ai/study-material.js'

describe('study material extraction', () => {
  it('cleans and chunks pasted text files', async () => {
    const result = await extractStudyMaterial('notes.md', 'text/markdown', Buffer.from('# Cell\n\nCells use energy.'))
    expect(result.content).toContain('Cells use energy.')
    expect(result.chunks.length).toBeGreaterThan(0)
  })

  it('reports unsupported image OCR clearly', async () => {
    await expect(extractStudyMaterial('notes.png', 'image/png', Buffer.from('image bytes'))).rejects.toMatchObject({ code: 'OCR_UNAVAILABLE' })
  })
})
