import { defineConfig } from 'vitest/config'

// Every test run, including `pnpm vitest run <file>`, uses the test environment.
process.loadEnvFile(new URL('./.env.testing', import.meta.url))

// Projects that touch make_knowledge_test truncate it before each test: their files run
// one at a time, and each project runs in its own group so two projects never overlap.
const databaseProject = {
  globalSetup: ['../../packages/core/src/testing/global-setup.ts'],
  setupFiles: ['../../packages/core/src/testing/setup-db.ts'],
  include: ['tests/**/*.test.ts'],
  fileParallelism: false,
}

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          ...databaseProject,
          name: 'core',
          root: './packages/core',
          sequence: { groupOrder: 0 },
        },
      },
      {
        test: {
          // Reads source files only; no database.
          name: 'arch',
          root: '.',
          include: ['tests/arch/**/*.test.ts'],
        },
      },
      {
        test: {
          ...databaseProject,
          name: 'api',
          root: './apps/api',
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
})
