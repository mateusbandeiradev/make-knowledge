import { defineConfig } from 'drizzle-kit'

// A descriptive name is what tells migrations apart in a review.
if (process.argv.includes('generate') && !process.argv.some((arg) => arg.startsWith('--name'))) {
  throw new Error('Pass a migration name: pnpm db:generate --name=<short_description>')
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
})
