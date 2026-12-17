import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import type { AppConfig } from '../config/load-config.ts'
import * as schema from './schema/index.ts'

export type Database = NodePgDatabase<typeof schema> & { $client: Pool }

/**
 * One pool per process. The server-side timeouts stop a stuck query or a
 * forgotten open transaction from holding a connection forever.
 */
export function createDb(config: Pick<AppConfig, 'databaseUrl'>): Database {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    idle_in_transaction_session_timeout: 10000,
  })
  return drizzle({ client: pool, schema })
}
