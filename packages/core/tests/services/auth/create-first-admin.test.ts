import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { createNodeArgon2idHasher } from '../../../src/adapters/password/node-argon2id.ts'
import { loadConfig } from '../../../src/config/load-config.ts'
import { userPasswords, users } from '../../../src/db/schema/index.ts'
import { createFirstAdmin } from '../../../src/services/auth/create-first-admin.ts'
import { createCaptureLogger } from '../../../src/testing/capture-logger.ts'
import { createTestDb } from '../../../src/testing/db.ts'
import { createUser } from '../../../src/testing/factories.ts'

const db = createTestDb()
const hasher = createNodeArgon2idHasher(loadConfig().passwordHash)

afterAll(async () => {
  await db.$client.end()
})

function deps() {
  const capture = createCaptureLogger()
  return { capture, deps: { db, hasher, logger: capture.logger } }
}

async function counts() {
  return { users: await db.$count(users), passwords: await db.$count(userPasswords) }
}

describe('createFirstAdmin', () => {
  it('creates an admin with the normalized email, must_change set and only the password hash', async () => {
    const { deps: serviceDeps } = deps()

    const result = await createFirstAdmin(serviceDeps, { email: ' Admin@Example.com ' })

    if (!result.ok) throw new Error(`unexpected refusal: ${result.error}`)
    const [user] = await db.select().from(users).where(eq(users.id, result.value.userId))
    const [password] = await db
      .select()
      .from(userPasswords)
      .where(eq(userPasswords.userId, result.value.userId))
    expect(user).toMatchObject({ email: 'admin@example.com', role: 'admin' })
    expect(password?.mustChange).toBe(true)
    expect(password?.passwordHash).toMatch(/^\$argon2id\$/)
    expect(password?.passwordHash).not.toContain(result.value.temporaryPassword)
    expect(
      await hasher.verify(password?.passwordHash ?? '', result.value.temporaryPassword),
    ).toMatchObject({ ok: true })
  })

  it('returns a temporary password of 24 random bytes in base64url', async () => {
    const { deps: serviceDeps } = deps()

    const result = await createFirstAdmin(serviceDeps, { email: 'admin@example.com' })

    if (!result.ok) throw new Error(`unexpected refusal: ${result.error}`)
    const { temporaryPassword } = result.value
    expect(temporaryPassword).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(Buffer.from(temporaryPassword, 'base64url')).toHaveLength(24)
  })

  it('refuses with admin_exists when an admin already exists and writes nothing', async () => {
    await createUser(db, hasher, { email: 'first@example.com', role: 'admin' })
    const before = await counts()
    const { deps: serviceDeps } = deps()

    const result = await createFirstAdmin(serviceDeps, { email: 'second@example.com' })

    expect(result).toEqual({ ok: false, error: 'admin_exists' })
    expect(await counts()).toEqual(before)
  })

  it('refuses with email_taken when the email already exists and writes nothing', async () => {
    await createUser(db, hasher, { email: 'member@example.com', role: 'member' })
    const before = await counts()
    const { deps: serviceDeps } = deps()

    const result = await createFirstAdmin(serviceDeps, { email: 'MEMBER@example.com' })

    expect(result).toEqual({ ok: false, error: 'email_taken' })
    expect(await counts()).toEqual(before)
  })

  it('never writes the temporary password to the log', async () => {
    const { deps: serviceDeps, capture } = deps()

    const result = await createFirstAdmin(serviceDeps, { email: 'admin@example.com' })

    if (!result.ok) throw new Error(`unexpected refusal: ${result.error}`)
    expect(capture.lines()).toContainEqual(
      expect.objectContaining({ event: 'first_admin_created', userId: result.value.userId }),
    )
    expect(capture.text()).not.toContain(result.value.temporaryPassword)
  })
})
