import { afterAll, describe, expect, it, vi } from 'vitest'
import { loadConfig } from '../../src/config/load-config.ts'
import { createCaptureLogger } from '../../src/testing/capture-logger.ts'
import { createTestDb } from '../../src/testing/db.ts'

const db = createTestDb()

afterAll(async () => {
  await db.$client.end()
})

async function show(setting: 'statement_timeout' | 'idle_in_transaction_session_timeout') {
  const result = await db.$client.query<Record<string, string>>(`SHOW ${setting}`)
  return result.rows[0]?.[setting]
}

describe('createDb', () => {
  it('applies a 5 second statement_timeout', async () => {
    expect(await show('statement_timeout')).toBe('5s')
  })

  it('applies a 10 second idle_in_transaction_session_timeout', async () => {
    expect(await show('idle_in_transaction_session_timeout')).toBe('10s')
  })

  it('configures a 5 second connection timeout and at most 10 connections', () => {
    expect(db.$client.options.connectionTimeoutMillis).toBe(5000)
    expect(db.$client.options.max).toBe(10)
  })

  it('survives an idle connection killed by the server, logs only the error code and reconnects', async () => {
    const capture = createCaptureLogger()
    const victim = createTestDb(undefined, capture.logger)
    try {
      const pid = await victim.$client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
      const backendPid = pid.rows[0]?.pid
      expect(backendPid).toBeTypeOf('number')

      // The connection is back in the pool, idle, when the server terminates it.
      await db.$client.query('SELECT pg_terminate_backend($1)', [backendPid])

      await vi.waitFor(() => {
        expect(capture.lines().map((line) => line.event)).toContain('db_idle_client_error')
      })
      const line = capture.lines().find((entry) => entry.event === 'db_idle_client_error')
      expect(line).toMatchObject({ level: 'error', code: '57P01' })
      expect(Object.keys(line ?? {}).sort()).toEqual(['code', 'event', 'level', 'time'])

      const url = new URL(loadConfig().databaseUrl)
      for (const secret of [url.username, url.password, url.hostname, url.pathname.slice(1)]) {
        expect(capture.text()).not.toContain(secret)
      }

      const again = await victim.$client.query<{ one: number }>('SELECT 1 AS one')
      expect(again.rows[0]?.one).toBe(1)
    } finally {
      await victim.$client.end()
    }
  })
})
