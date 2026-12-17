import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONFIG_VARIABLES } from '../../src/config/load-config.ts'

const repositoryRoot = new URL('../../../../', import.meta.url)
const exampleFiles = ['.env.example', '.env.testing.example', '.env.e2e.example']

function declaredVariables(file: string): string[] {
  return readFileSync(new URL(file, repositoryRoot), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.slice(0, line.indexOf('=')))
}

describe('env examples', () => {
  it('every env example declares every variable read by loadConfig', () => {
    expect(CONFIG_VARIABLES.length).toBeGreaterThan(0)
    for (const file of exampleFiles) {
      const declared = declaredVariables(file)
      const missing = CONFIG_VARIABLES.filter((name) => !declared.includes(name))
      expect({ file, missing }).toEqual({ file, missing: [] })
    }
  })
})
