import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { userPasswords, users } from '../../src/db/schema/index.ts'
import { createTestDb, truncateAll } from '../../src/testing/db.ts'

const db = createTestDb()

afterAll(async () => {
  await db.$client.end()
})

describe('test database utilities', () => {
  it('refuses a database whose name does not end in _test', () => {
    expect(() => createTestDb('postgres://user:pass@localhost:5432/make_knowledge')).toThrow(
      /_test/,
    )
    expect(() => createTestDb('postgres://user:pass@localhost:5432/make_knowledge_e2e')).toThrow(
      /_test/,
    )
  })

  it('truncates every schema table and keeps the migrations journal', async () => {
    const [user] = await db.insert(users).values({ email: 'someone@example.com' }).returning()
    if (!user) throw new Error('user was not inserted')
    await db
      .insert(userPasswords)
      .values({ userId: user.id, passwordHash: 'hash', changedAt: new Date() })

    await truncateAll(db)

    expect(await db.$count(users)).toBe(0)
    expect(await db.$count(userPasswords)).toBe(0)
    const journal = await db.execute<{ count: string }>(
      sql`SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations`,
    )
    expect(Number(journal.rows[0]?.count)).toBeGreaterThan(0)
  })
})
