import { Types } from 'mongoose'
import { ApiError } from './api-error.js'

const PREFIX = 'date_'

export function toPublicDateId(id: Types.ObjectId | string): string {
  const raw = typeof id === 'string' ? id : id.toString()
  return raw.startsWith(PREFIX) ? raw : `${PREFIX}${raw}`
}

export function fromPublicDateId(id: string): Types.ObjectId {
  const raw = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id
  if (!Types.ObjectId.isValid(raw)) {
    throw new ApiError(400, 'INVALID_DATE_ID', `Invalid important date id: ${id}`)
  }
  return new Types.ObjectId(raw)
}
