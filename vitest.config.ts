import { defineConfig } from 'vitest/config'

// Every test run, including `pnpm vitest run <file>`, uses the test environment.
process.loadEnvFile(new URL('./.env.testing', import.meta.url))

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'core',
          root: './packages/core',
          include: ['tests/**/*.test.ts'],
          globalSetup: ['./src/testing/global-setup.ts'],
          setupFiles: ['./src/testing/setup-db.ts'],
          // Every file shares make_knowledge_test and truncates it: files run one at a time.
          fileParallelism: false,
        },
      },
    ],
  },
})
