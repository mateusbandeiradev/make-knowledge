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
        },
      },
    ],
  },
})
