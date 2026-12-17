import { loadConfig } from '../config/load-config.ts'
import { createDb } from './client.ts'
import { migrate } from './migrate.ts'

// Entry point of `pnpm db:migrate`: applies the migrations to the database of the loaded env file.
const db = createDb(loadConfig())
try {
  await migrate(db)
  console.log('Migrations applied.')
} finally {
  await db.$client.end()
}
