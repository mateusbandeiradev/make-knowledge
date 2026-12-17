import type { Database } from '../db/client.ts'
import { userPasswords, users } from '../db/schema/index.ts'
import type { PasswordHasher } from '../ports/password-hasher.ts'

let sequence = 0

/**
 * Inserts a user with a known password straight into the database. The password
 * goes through the real hasher, so signing in with it exercises the real adapter.
 */
export async function createUser(
  db: Database,
  hasher: PasswordHasher,
  overrides: {
    email?: string
    role?: 'admin' | 'member'
    password?: string
    mustChange?: boolean
  } = {},
): Promise<{ id: string; email: string; password: string }> {
  sequence += 1
  const email = overrides.email ?? `user-${sequence}@example.com`
  const password = overrides.password ?? `test-password-${sequence}`
  const passwordHash = await hasher.hash(password)

  const [user] = await db
    .insert(users)
    .values({ email, role: overrides.role ?? 'member' })
    .returning({ id: users.id })
  if (!user) throw new Error('createUser: insert returned no row')
  await db.insert(userPasswords).values({
    userId: user.id,
    passwordHash,
    mustChange: overrides.mustChange ?? false,
    changedAt: new Date(),
  })
  return { id: user.id, email, password }
}
