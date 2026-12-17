export {
  CONFIG_VARIABLES,
  ConfigError,
  loadConfig,
  type AppConfig,
  type ConfigIssue,
} from './config/load-config.ts'
export { createDb, type Database } from './db/client.ts'
export { migrate } from './db/migrate.ts'
export { userPasswords, userRole, users, type NewUser, type User } from './db/schema/index.ts'
export type { LogFields, Logger } from './ports/logger.ts'
export { createJsonLogger } from './adapters/logger/json-logger.ts'
export type { PasswordHasher, PasswordVerification } from './ports/password-hasher.ts'
export { createNodeArgon2idHasher } from './adapters/password/node-argon2id.ts'
export type { Result } from './result.ts'
export { createFirstAdmin, type CreateFirstAdminDeps } from './services/auth/index.ts'
export { health } from './services/health/index.ts'
