import { afterAll, beforeEach } from 'vitest'
import { createTestDb, truncateAll } from './db.ts'

const db = createTestDb()

beforeEach(async () => {
  // Clean before, not after: the state of a failed test stays available for inspection.
  await truncateAll(db)
})

afterAll(async () => {
  await db.$client.end()
})
