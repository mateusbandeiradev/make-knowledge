import { getTableName, is, sql } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { createJsonLogger } from '../adapters/logger/json-logger.ts'
import { loadConfig } from '../config/load-config.ts'
import { createDb, type Database } from '../db/client.ts'
import * as schema from '../db/schema/index.ts'
import type { Logger } from '../ports/logger.ts'

/**
 * Creates a client for the test database. Refuses any database whose name does
 * not end in `_test`, so a wrong env file can never wipe development or e2e data.
 */
export function createTestDb(
  databaseUrl: string = loadConfig().databaseUrl,
  logger: Logger = createJsonLogger(),
): Database {
  const name = new URL(databaseUrl).pathname.replace(/^\//, '')
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to use database "${name}" for tests: its name must end in _test.`)
  }
  return createDb({ databaseUrl }, logger)
}

const schemaTables = Object.values(schema).filter((value) => is(value, PgTable))

/** Empties every table of the schema in one statement; the migrations journal is untouched. */
export async function truncateAll(db: Database): Promise<void> {
  const names = schemaTables.map((table) => sql.identifier(getTableName(table)))
  await db.execute(sql`TRUNCATE TABLE ${sql.join(names, sql`, `)} RESTART IDENTITY CASCADE`)
}
