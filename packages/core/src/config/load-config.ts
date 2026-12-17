import * as z from 'zod'

// OWASP minimum for Argon2id; production refuses to start below it.
const PRODUCTION_MIN_MEMORY_KIB = 19456
const PRODUCTION_MIN_PASSES = 2

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_URL: z.url({ protocol: /^https?$/ }),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    SESSION_SECRET: z.string().min(32),
    TWO_FACTOR_ENCRYPTION_KEY: z.string().min(32),
    TRUST_PROXY: z.stringbool().default(false),
    PASSWORD_HASH_MEMORY_KIB: z.coerce.number().int().min(8).default(19456),
    PASSWORD_HASH_PASSES: z.coerce.number().int().min(1).default(2),
    PASSWORD_HASH_PARALLELISM: z.coerce.number().int().min(1).max(255).default(1),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return
    if (env.PASSWORD_HASH_MEMORY_KIB < PRODUCTION_MIN_MEMORY_KIB) {
      ctx.addIssue({
        code: 'custom',
        path: ['PASSWORD_HASH_MEMORY_KIB'],
        message: `must be at least ${PRODUCTION_MIN_MEMORY_KIB} in production`,
      })
    }
    if (env.PASSWORD_HASH_PASSES < PRODUCTION_MIN_PASSES) {
      ctx.addIssue({
        code: 'custom',
        path: ['PASSWORD_HASH_PASSES'],
        message: `must be at least ${PRODUCTION_MIN_PASSES} in production`,
      })
    }
  })

/** Names of every environment variable read by `loadConfig`. */
export const CONFIG_VARIABLES = Object.keys(envSchema.shape)

export type AppConfig = {
  readonly nodeEnv: 'development' | 'test' | 'production'
  readonly port: number
  readonly appUrl: string
  readonly databaseUrl: string
  readonly sessionSecret: string
  readonly twoFactorEncryptionKey: string
  readonly trustProxy: boolean
  readonly cookieSecure: boolean
  readonly passwordHash: {
    readonly memoryKib: number
    readonly passes: number
    readonly parallelism: number
  }
}

export type ConfigIssue = { variable: string; problem: string }

export class ConfigError extends Error {
  readonly issues: readonly ConfigIssue[]

  constructor(issues: readonly ConfigIssue[]) {
    super(
      `Invalid environment:\n${issues.map((issue) => `  ${issue.variable}: ${issue.problem}`).join('\n')}`,
    )
    this.name = 'ConfigError'
    this.issues = issues
  }
}

// Zod's default messages describe the expected shape, never the received value,
// so they are safe to show even for secrets.
function toIssues(error: z.ZodError): ConfigIssue[] {
  return error.issues.map((issue) => ({
    variable: issue.path.map(String).join('.') || '(environment)',
    problem: issue.code === 'invalid_type' ? 'is required' : issue.message,
  }))
}

/**
 * Validates the environment once, at process start. An empty value counts as
 * unset, which is what an `.env` line such as `SESSION_SECRET=` means.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const present = Object.fromEntries(
    CONFIG_VARIABLES.flatMap((name) => {
      const value = env[name]
      return value === undefined || value === '' ? [] : [[name, value]]
    }),
  )
  const parsed = envSchema.safeParse(present)
  if (!parsed.success) throw new ConfigError(toIssues(parsed.error))

  const e = parsed.data
  return Object.freeze({
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    appUrl: e.APP_URL,
    databaseUrl: e.DATABASE_URL,
    sessionSecret: e.SESSION_SECRET,
    twoFactorEncryptionKey: e.TWO_FACTOR_ENCRYPTION_KEY,
    trustProxy: e.TRUST_PROXY,
    cookieSecure: e.APP_URL.startsWith('https:'),
    passwordHash: Object.freeze({
      memoryKib: e.PASSWORD_HASH_MEMORY_KIB,
      passes: e.PASSWORD_HASH_PASSES,
      parallelism: e.PASSWORD_HASH_PARALLELISM,
    }),
  })
}
