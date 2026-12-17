import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from '../../src/config/load-config.ts'

const validEnv = {
  NODE_ENV: 'development',
  APP_URL: 'http://make-knowledge.localhost',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/make_knowledge',
  SESSION_SECRET: 'a-session-secret-that-is-long-enough-1234',
  TWO_FACTOR_ENCRYPTION_KEY: 'a-two-factor-key-that-is-long-enough-1234',
} satisfies Record<string, string>

function configErrorOf(env: Record<string, string | undefined>): ConfigError {
  try {
    loadConfig(env)
  } catch (error) {
    if (error instanceof ConfigError) return error
    throw error
  }
  throw new Error('expected loadConfig to throw a ConfigError')
}

describe('loadConfig', () => {
  it('loads a valid environment applying the defaults', () => {
    const config = loadConfig(validEnv)

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 3000,
      appUrl: 'http://make-knowledge.localhost',
      databaseUrl: 'postgres://user:pass@localhost:5432/make_knowledge',
      sessionSecret: validEnv.SESSION_SECRET,
      twoFactorEncryptionKey: validEnv.TWO_FACTOR_ENCRYPTION_KEY,
      trustProxy: false,
      cookieSecure: false,
      passwordHash: { memoryKib: 19456, passes: 2, parallelism: 1 },
    })
  })

  it('refuses a missing required variable listing its name', () => {
    const { DATABASE_URL: _omitted, ...env } = validEnv

    const error = configErrorOf(env)

    expect(error.issues.map((issue) => issue.variable)).toEqual(['DATABASE_URL'])
    expect(error.message).toContain('DATABASE_URL')
  })

  it('refuses SESSION_SECRET shorter than 32 characters', () => {
    const error = configErrorOf({ ...validEnv, SESSION_SECRET: 'short' })

    expect(error.issues.map((issue) => issue.variable)).toEqual(['SESSION_SECRET'])
  })

  it('refuses TWO_FACTOR_ENCRYPTION_KEY shorter than 32 characters', () => {
    const error = configErrorOf({ ...validEnv, TWO_FACTOR_ENCRYPTION_KEY: 'x'.repeat(31) })

    expect(error.issues.map((issue) => issue.variable)).toEqual(['TWO_FACTOR_ENCRYPTION_KEY'])
  })

  it('refuses password hash memory below 19456 KiB in production', () => {
    const error = configErrorOf({
      ...validEnv,
      NODE_ENV: 'production',
      PASSWORD_HASH_MEMORY_KIB: '19455',
    })

    expect(error.issues.map((issue) => issue.variable)).toEqual(['PASSWORD_HASH_MEMORY_KIB'])
  })

  it('refuses fewer than 2 password hash passes in production', () => {
    const error = configErrorOf({ ...validEnv, NODE_ENV: 'production', PASSWORD_HASH_PASSES: '1' })

    expect(error.issues.map((issue) => issue.variable)).toEqual(['PASSWORD_HASH_PASSES'])
  })

  it('accepts low password hash parameters outside production', () => {
    const config = loadConfig({
      ...validEnv,
      NODE_ENV: 'test',
      PASSWORD_HASH_MEMORY_KIB: '1024',
      PASSWORD_HASH_PASSES: '1',
    })

    expect(config.passwordHash).toEqual({ memoryKib: 1024, passes: 1, parallelism: 1 })
  })

  it('parses TRUST_PROXY with stringbool and defaults it to false', () => {
    expect(loadConfig(validEnv).trustProxy).toBe(false)
    expect(loadConfig({ ...validEnv, TRUST_PROXY: '' }).trustProxy).toBe(false)
    expect(loadConfig({ ...validEnv, TRUST_PROXY: 'true' }).trustProxy).toBe(true)
    // A plain boolean coercion would read "false" as true.
    expect(loadConfig({ ...validEnv, TRUST_PROXY: 'false' }).trustProxy).toBe(false)
    expect(configErrorOf({ ...validEnv, TRUST_PROXY: 'maybe' }).issues[0]?.variable).toBe(
      'TRUST_PROXY',
    )
  })

  it('derives cookieSecure from an https APP_URL', () => {
    expect(loadConfig({ ...validEnv, APP_URL: 'https://kb.example.com' }).cookieSecure).toBe(true)
    expect(loadConfig({ ...validEnv, APP_URL: 'http://kb.example.com' }).cookieSecure).toBe(false)
  })

  it('never includes variable values in the error message', () => {
    const values = {
      SESSION_SECRET: 'leaky-session-value',
      TWO_FACTOR_ENCRYPTION_KEY: 'leaky-two-factor-value',
      DATABASE_URL: 'not a url with leaky-database-value',
      PORT: 'leaky-port-value',
      TRUST_PROXY: 'leaky-trust-value',
      APP_URL: 'leaky-app-url-value',
    }

    const error = configErrorOf({ ...validEnv, ...values })

    expect(error.issues.map((issue) => issue.variable).sort()).toEqual(Object.keys(values).sort())
    const text = `${error.message}\n${JSON.stringify(error.issues)}`
    for (const value of Object.values(values)) {
      expect(text).not.toContain(value)
    }
  })
})
