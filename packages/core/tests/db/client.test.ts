import { afterAll, describe, expect, it } from 'vitest'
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
})
