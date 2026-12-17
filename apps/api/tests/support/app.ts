import { createDb, createNodeArgon2idHasher, loadConfig, type Database } from '@make-knowledge/core'
import { createCaptureLogger, createTestDb } from '@make-knowledge/core/testing'
import { createApp } from '../../src/app.ts'
import type { AppDeps } from '../../src/deps.ts'

/** The real app over the test database, with the log kept in memory. */
export function createTestApp(options: { db?: Database } = {}) {
  const config = loadConfig()
  const db = options.db ?? createTestDb()
  const capture = createCaptureLogger()
  const deps: AppDeps = {
    config,
    db,
    hasher: createNodeArgon2idHasher(config.passwordHash),
    logger: capture.logger,
  }
  return { app: createApp(deps), deps, capture, close: () => db.$client.end() }
}

/** A database client that never connects: the address is not routable. */
export function createUnreachableDb(): Database {
  return createDb(
    { databaseUrl: 'postgres://user:pass@10.255.255.1:5432/unreachable_test' },
    createCaptureLogger().logger,
  )
}
