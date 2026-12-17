import { fileURLToPath } from 'node:url'
import { migrate as runDrizzleMigrations } from 'drizzle-orm/node-postgres/migrator'
import type { Database } from './client.ts'

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Applies the pending migrations; the drizzle-kit journal makes it a no-op when up to date. */
export async function migrate(db: Database): Promise<void> {
  await runDrizzleMigrations(db, { migrationsFolder })
}
