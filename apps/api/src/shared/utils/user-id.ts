import { Types } from 'mongoose'
import { ApiError } from './api-error.js'

const PREFIX = 'usr_'

export function toPublicUserId(id: Types.ObjectId | string): string {
  const raw = typeof id === 'string' ? id : id.toString()
  return raw.startsWith(PREFIX) ? raw : `${PREFIX}${raw}`
}

export function fromPublicUserId(id: string): Types.ObjectId {
  const raw = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id
  if (!Types.ObjectId.isValid(raw)) {
    throw new ApiError(400, 'INVALID_USER_ID', `Invalid user id: ${id}`)
  }
  return new Types.ObjectId(raw)
}
