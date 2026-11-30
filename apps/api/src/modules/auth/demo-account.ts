import { User } from '../../models/User.js'
import { env } from '../../config/env.js'
import { hashPassword } from '../../shared/utils/password.js'
import { toPublicUserId } from '../../shared/utils/user-id.js'
import { createStarterSubscription } from '../billing/billing.service.js'
import { ApiError } from '../../shared/utils/api-error.js'
import { loginUser } from './auth.service.js'

export const DEMO_ACCOUNT_NAME = 'Alex Morgan'
export const DEMO_ACCOUNT_EMAIL = 'alex@memoroute.demo'

export async function ensureDemoAccount(): Promise<void> {
  if (!env.DEMO_ACCOUNT_ENABLED) return
  if (!env.DEMO_ACCOUNT_PASSWORD) {
    throw new Error('DEMO_ACCOUNT_PASSWORD must be configured when DEMO_ACCOUNT_ENABLED is true.')
  }

  let user = await User.findOne({ email: DEMO_ACCOUNT_EMAIL })
  const passwordHash = await hashPassword(env.DEMO_ACCOUNT_PASSWORD)
  if (user) {
    if (!user.demoAccount) {
      throw new Error(`Cannot initialize demo account: ${DEMO_ACCOUNT_EMAIL} belongs to a regular user.`)
    }
    user.passwordHash = passwordHash
    user.name = DEMO_ACCOUNT_NAME
    await user.save()
  } else {
    try {
      user = await User.create({
        name: DEMO_ACCOUNT_NAME,
        email: DEMO_ACCOUNT_EMAIL,
        passwordHash,
        demoAccount: true,
      })
    } catch (error) {
      // A second API process may seed at the same time. Re-read the unique email
      // record and only adopt it if it was created by this seeder.
      const racedUser = await User.findOne({ email: DEMO_ACCOUNT_EMAIL })
      if (!racedUser?.demoAccount) throw error
      racedUser.passwordHash = passwordHash
      racedUser.name = DEMO_ACCOUNT_NAME
      await racedUser.save()
      user = racedUser
    }
  }

  await createStarterSubscription(toPublicUserId(user._id))
}

export async function loginDemoAccount() {
  if (!env.DEMO_ACCOUNT_ENABLED || !env.DEMO_ACCOUNT_PASSWORD) {
    throw new ApiError(404, 'DEMO_LOGIN_DISABLED', 'Demo login is not enabled.')
  }
  // Demo login follows the exact same password-hash verification and token
  // issuance path as a normal account login. The password stays server-side.
  return loginUser({ email: DEMO_ACCOUNT_EMAIL, password: env.DEMO_ACCOUNT_PASSWORD })
}
