import AdmZip from 'adm-zip'
import mammoth from 'mammoth'
import { PDFParse } from 'pdf-parse'
import { ApiError } from '../utils/api-error.js'

const MAX_CHARS = 250_000

function cleanText(value: string): string {
  return value.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

function splitIntoChunks(value: string, limit = 1200): string[] {
  const paragraphs = value.split(/\n\s*\n/)
  const chunks: string[] = []
  let current = ''
  for (const paragraph of paragraphs) {
    const part = paragraph.trim()
    if (!part) continue
    if (current && current.length + part.length + 2 > limit) {
      chunks.push(current)
      current = ''
    }
    if (part.length > limit) {
      for (let index = 0; index < part.length; index += limit) chunks.push(part.slice(index, index + limit))
    } else {
      current = current ? `${current}\n\n${part}` : part
    }
  }
  if (current) chunks.push(current)
  return chunks
}

function xmlText(xml: string): string {
  return xml.replace(/<a:br\s*\/>/g, '\n').replace(/<\/a:p>/g, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
}

export async function extractStudyMaterial(filename: string, mimeType: string, buffer: Buffer) {
  if (buffer.length === 0) throw new ApiError(400, 'EMPTY_FILE', 'Choose a file that contains study material.')
  const extension = filename.toLowerCase().split('.').pop() ?? ''
  let extracted = ''
  try {
    if (['txt', 'md', 'markdown'].includes(extension)) {
      extracted = buffer.toString('utf8')
    } else if (extension === 'docx') {
      extracted = (await mammoth.extractRawText({ buffer })).value
    } else if (extension === 'pptx') {
      const zip = new AdmZip(buffer)
      extracted = zip.getEntries()
        .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.entryName))
        .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true }))
        .map((entry) => xmlText(entry.getData().toString('utf8')))
        .join('\n\n')
    } else if (extension === 'pdf') {
      const parser = new PDFParse({ data: buffer })
      try { extracted = (await parser.getText()).text } finally { await parser.destroy() }
    } else if (/\.(png|jpe?g|webp|gif)$/i.test(filename) || mimeType.startsWith('image/')) {
      throw new ApiError(415, 'OCR_UNAVAILABLE', 'Image uploads are recognized but OCR is not configured. Paste the text or upload a searchable document instead.')
    } else {
      throw new ApiError(415, 'UNSUPPORTED_FILE_TYPE', 'Supported formats are PDF, DOCX, PPTX, TXT, and Markdown.')
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(422, 'EXTRACTION_FAILED', 'Could not read this file. Check that it is a valid, text-readable document.')
  }

  const content = cleanText(extracted).slice(0, MAX_CHARS)
  if (content.length < 20) throw new ApiError(422, 'NO_TEXT_EXTRACTED', 'This file does not contain enough readable text to make a study topic.')
  return { content, chunks: splitIntoChunks(content) }
}
