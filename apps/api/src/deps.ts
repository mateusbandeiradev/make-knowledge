import {
  createDb,
  createJsonLogger,
  createNodeArgon2idHasher,
  type AppConfig,
  type Database,
  type Logger,
  type PasswordHasher,
} from '@make-knowledge/core'

export type AppDeps = {
  config: AppConfig
  db: Database
  hasher: PasswordHasher
  logger: Logger
}

/** Composes the process dependencies once, at start-up. */
export function buildDeps(config: AppConfig): AppDeps {
  const logger = createJsonLogger()
  return {
    config,
    db: createDb(config, logger),
    hasher: createNodeArgon2idHasher(config.passwordHash),
    logger,
  }
}
