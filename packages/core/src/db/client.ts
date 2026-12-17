import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import type { AppConfig } from '../config/load-config.ts'
import type { Logger } from '../ports/logger.ts'
import * as schema from './schema/index.ts'

export type Database = NodePgDatabase<typeof schema> & { $client: Pool }

/**
 * One pool per process. The server-side timeouts stop a stuck query or a
 * forgotten open transaction from holding a connection forever.
 */
export function createDb(config: Pick<AppConfig, 'databaseUrl'>, logger: Logger): Database {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    idle_in_transaction_session_timeout: 10000,
  })
  // An idle client dropped by the server (restart, failover, pg_terminate_backend) is
  // emitted here; without a listener the process crashes. The pool already discards the
  // client and the next query opens a new connection. Only the code is logged: the error
  // and the client carry the connection parameters, password included.
  pool.on('error', (error) => {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined
    logger.error('db_idle_client_error', { code })
  })
  return drizzle({ client: pool, schema })
}
