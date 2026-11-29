import { Types } from 'mongoose'
import { ApiError } from './api-error.js'

const PREFIX = 'resource_'

export function toPublicResourceId(id: Types.ObjectId | string): string {
  return `${PREFIX}${id.toString()}`
}

export function fromPublicResourceId(id: string): Types.ObjectId {
  const raw = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : ''
  if (!/^[a-f\d]{24}$/i.test(raw)) {
    throw new ApiError(400, 'INVALID_RESOURCE_ID', 'The study material identifier is invalid.')
  }
  return new Types.ObjectId(raw)
}
