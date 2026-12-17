import { parseArgs } from 'node:util'
import {
  ConfigError,
  createDb,
  createFirstAdmin,
  createJsonLogger,
  createNodeArgon2idHasher,
  loadConfig,
  type Logger,
} from '@make-knowledge/core'
import { emailSchema } from '@make-knowledge/core/schemas'

const USAGE = 'Usage: pnpm --filter @make-knowledge/api admin:create --email <e-mail>'

export type CreateAdminIo = {
  argv: string[]
  env: Record<string, string | undefined>
  stdout: (line: string) => void
  stderr: (line: string) => void
  logger?: Logger
}

/**
 * Creates the first administrator. Exit codes: 0 created, 1 invalid input or
 * environment, 2 refused. The temporary password goes only to stdout, once.
 */
export async function runCreateAdmin(io: CreateAdminIo): Promise<0 | 1 | 2> {
  let rawEmail: string | undefined
  try {
    // Strict parsing: an unknown option (a password chosen by hand, for instance) is refused.
    const { values } = parseArgs({
      args: io.argv,
      options: { email: { type: 'string' } },
      strict: true,
      allowPositionals: false,
    })
    rawEmail = values.email
  } catch {
    io.stderr(`Invalid arguments. ${USAGE}`)
    return 1
  }

  const email = emailSchema.safeParse(rawEmail ?? '')
  if (!email.success) {
    io.stderr(`A valid --email is required. ${USAGE}`)
    return 1
  }

  let config
  try {
    config = loadConfig(io.env)
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error
    io.stderr(error.message)
    return 1
  }

  const logger = io.logger ?? createJsonLogger((line) => io.stderr(line.trimEnd()))
  const db = createDb(config, logger)
  try {
    const hasher = createNodeArgon2idHasher(config.passwordHash)
    const result = await createFirstAdmin({ db, hasher, logger }, { email: email.data })
    if (!result.ok) {
      io.stderr(
        result.error === 'admin_exists'
          ? 'Refused: an administrator already exists.'
          : 'Refused: this e-mail is already registered.',
      )
      return 2
    }
    io.stdout(`First administrator created: ${email.data}`)
    io.stdout(`Temporary password (shown only now): ${result.value.temporaryPassword}`)
    io.stdout('It must be changed at the first sign-in.')
    return 0
  } finally {
    await db.$client.end()
  }
}

if (import.meta.main) {
  const code = await runCreateAdmin({
    argv: process.argv.slice(2),
    env: process.env,
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`),
  })
  process.exit(code)
}
