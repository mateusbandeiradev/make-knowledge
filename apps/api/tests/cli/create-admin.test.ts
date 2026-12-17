import { createNodeArgon2idHasher, loadConfig, userPasswords, users } from '@make-knowledge/core'
import { createCaptureLogger, createTestDb, createUser } from '@make-knowledge/core/testing'
import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { runCreateAdmin } from '../../src/cli/create-admin.ts'

const db = createTestDb()
const hasher = createNodeArgon2idHasher(loadConfig().passwordHash)
const applicationName = 'create-admin-cli-test'

afterAll(async () => {
  await db.$client.end()
})

// The command builds its own pool; a tagged connection string lets the test find its connections.
function testEnv(): Record<string, string | undefined> {
  const url = new URL(loadConfig().databaseUrl)
  url.searchParams.set('application_name', applicationName)
  return { ...process.env, DATABASE_URL: url.toString() }
}

async function run(argv: string[], env: Record<string, string | undefined> = testEnv()) {
  const stdout: string[] = []
  const stderr: string[] = []
  const capture = createCaptureLogger()
  const code = await runCreateAdmin({
    argv,
    env,
    stdout: (line) => stdout.push(line),
    stderr: (line) => stderr.push(line),
    logger: capture.logger,
  })
  return { code, stdout, stderr, log: capture.text() }
}

async function counts() {
  return { users: await db.$count(users), passwords: await db.$count(userPasswords) }
}

function temporaryPasswordIn(stdout: string[]): string {
  const matches = stdout.join('\n').match(/[A-Za-z0-9_-]{32}/g) ?? []
  const [password] = matches
  if (matches.length !== 1 || !password) throw new Error('expected exactly one temporary password')
  return password
}

describe('runCreateAdmin', () => {
  it('prints the temporary password once on stdout and exits 0', async () => {
    const result = await run(['--email', ' Admin@Example.com '])

    expect(result.code).toBe(0)
    const password = temporaryPasswordIn(result.stdout)
    expect(result.stdout.join('\n').split(password)).toHaveLength(2)
    expect(result.stderr.join('\n')).not.toContain(password)
    const [user] = await db.select().from(users)
    expect(user).toMatchObject({ email: 'admin@example.com', role: 'admin' })
  })

  it('exits 2 without writing when an admin already exists', async () => {
    await createUser(db, hasher, { email: 'first@example.com', role: 'admin' })
    const before = await counts()

    const result = await run(['--email', 'second@example.com'])

    expect(result.code).toBe(2)
    expect(result.stdout).toEqual([])
    expect(await counts()).toEqual(before)
  })

  it('exits 2 without writing when the email already exists', async () => {
    await createUser(db, hasher, { email: 'member@example.com', role: 'member' })
    const before = await counts()

    const result = await run(['--email', 'member@example.com'])

    expect(result.code).toBe(2)
    expect(result.stdout).toEqual([])
    expect(await counts()).toEqual(before)
  })

  it('exits 1 for an invalid email', async () => {
    const result = await run(['--email', 'not-an-email'])

    expect(result.code).toBe(1)
    expect(await counts()).toEqual({ users: 0, passwords: 0 })
  })

  it('exits 1 for an unknown option such as --password', async () => {
    const result = await run(['--email', 'admin@example.com', '--password', 'chosen-by-hand'])

    expect(result.code).toBe(1)
    expect(result.stderr.join('\n')).not.toContain('chosen-by-hand')
    expect(await counts()).toEqual({ users: 0, passwords: 0 })
  })

  it('exits 1 for an invalid environment without printing values', async () => {
    const secret = 'too-short-secret-value'

    const result = await run(['--email', 'admin@example.com'], {
      ...testEnv(),
      SESSION_SECRET: secret,
    })

    expect(result.code).toBe(1)
    const output = [...result.stdout, ...result.stderr].join('\n')
    expect(output).toContain('SESSION_SECRET')
    expect(output).not.toContain(secret)
    expect(await counts()).toEqual({ users: 0, passwords: 0 })
  })

  it('closes the database connection when it finishes', async () => {
    await run(['--email', 'admin@example.com'])
    await run(['--email', 'admin@example.com'])

    const open = await db.execute<{ count: string }>(
      sql`SELECT count(*)::text AS count FROM pg_stat_activity WHERE application_name = ${applicationName}`,
    )
    expect(Number(open.rows[0]?.count)).toBe(0)
  })

  it('keeps the temporary password out of the captured log', async () => {
    const result = await run(['--email', 'admin@example.com'])

    expect(result.code).toBe(0)
    expect(result.log).not.toBe('')
    expect(result.log).not.toContain(temporaryPasswordIn(result.stdout))
  })
})
