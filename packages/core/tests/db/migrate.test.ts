import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { migrate } from '../../src/db/migrate.ts'
import { users } from '../../src/db/schema/index.ts'
import { createTestDb } from '../../src/testing/db.ts'

const db = createTestDb()

afterAll(async () => {
  await db.$client.end()
})

async function appliedMigrations(): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations`,
  )
  return Number(result.rows[0]?.count)
}

describe('migrate', () => {
  it('creates the users and user_passwords tables with the user_role enum', async () => {
    const tables = await db.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name IN ('users', 'user_passwords')
          ORDER BY table_name`,
    )
    const labels = await db.execute<{ enumlabel: string }>(
      sql`SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = 'user_role' ORDER BY e.enumsortorder`,
    )

    expect(tables.rows.map((row) => row.table_name)).toEqual(['user_passwords', 'users'])
    expect(labels.rows.map((row) => row.enumlabel)).toEqual(['admin', 'member'])
  })

  it('is a no-op when run twice', async () => {
    const before = await appliedMigrations()

    await migrate(db)
    await migrate(db)

    expect(before).toBeGreaterThan(0)
    expect(await appliedMigrations()).toBe(before)
  })

  it('enforces a unique email', async () => {
    await db.insert(users).values({ email: 'same@example.com' })

    await expect(db.insert(users).values({ email: 'same@example.com' })).rejects.toMatchObject({
      cause: { code: '23505', constraint: 'users_email_uq' },
    })
  })
})
