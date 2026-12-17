import { migrate } from '../db/migrate.ts'
import { createTestDb } from './db.ts'

// Runs once per test run, before any worker: the test database gets the same migrations as production.
export default async function setup(): Promise<void> {
  const db = createTestDb()
  try {
    await migrate(db)
  } finally {
    await db.$client.end()
  }
}
