import { randomBytes } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { userPasswords, users } from '../../db/schema/index.ts'
import type { Logger } from '../../ports/logger.ts'
import type { PasswordHasher } from '../../ports/password-hasher.ts'
import type { Result } from '../../result.ts'
import { emailSchema } from '../../schemas/auth.ts'

const TEMPORARY_PASSWORD_BYTES = 24

// Serializes concurrent installs: two runs at once must not both see "no admin yet".
const FIRST_ADMIN_LOCK = 734_001

export type CreateFirstAdminDeps = { db: Database; hasher: PasswordHasher; logger: Logger }

/**
 * Creates the first administrator with a random temporary password that must be
 * changed at first sign-in. The temporary password is returned once and never logged.
 */
export async function createFirstAdmin(
  deps: CreateFirstAdminDeps,
  input: { email: string },
): Promise<Result<{ userId: string; temporaryPassword: string }, 'admin_exists' | 'email_taken'>> {
  const email = emailSchema.parse(input.email)
  const temporaryPassword = randomBytes(TEMPORARY_PASSWORD_BYTES).toString('base64url')
  // Hashing is slow on purpose; it runs before the transaction so no lock waits on it.
  const passwordHash = await deps.hasher.hash(temporaryPassword)

  const outcome = await deps.db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FIRST_ADMIN_LOCK})`)
    const [admin] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1)
    if (admin) return { ok: false, error: 'admin_exists' } as const
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    if (existing) return { ok: false, error: 'email_taken' } as const

    const [user] = await tx
      .insert(users)
      .values({ email, role: 'admin' })
      .returning({ id: users.id })
    if (!user) throw new Error('Inserting the first admin returned no row.')
    await tx
      .insert(userPasswords)
      .values({ userId: user.id, passwordHash, mustChange: true, changedAt: new Date() })
    return { ok: true, value: { userId: user.id } } as const
  })

  if (!outcome.ok) {
    deps.logger.warn('first_admin_refused', { reason: outcome.error })
    return outcome
  }
  deps.logger.info('first_admin_created', { userId: outcome.value.userId })
  return { ok: true, value: { userId: outcome.value.userId, temporaryPassword } }
}
