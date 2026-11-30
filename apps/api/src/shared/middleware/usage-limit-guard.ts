import type { FastifyReply, FastifyRequest } from 'fastify'
import { assertCanEvaluate } from '../../modules/billing/usage-policy.service.js'

export async function usageLimitGuard(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  if (!request.user) {
    return
  }

  if (request.isMultipart()) {
    return
  }

  // Session retries return a saved answer; fresh answers are checked in the service.
  if ((request.body as { sessionId?: unknown } | undefined)?.sessionId) return

  await assertCanEvaluate(request.user.id, 'text')
}
