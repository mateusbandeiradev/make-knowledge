import { apiErrorSchema } from '@make-knowledge/core/schemas'
import { afterAll, describe, expect, it } from 'vitest'
import { createTestApp, createUnreachableDb } from '../support/app.ts'

const { app, close } = createTestApp()

afterAll(async () => {
  await close()
})

describe('GET /api/health', () => {
  it('responds 200 with status ok without a session', async () => {
    const res = await app.request('/api/health')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
  })

  it('responds 503 service_unavailable without internal details when the database is unreachable', async () => {
    const unreachable = createTestApp({ db: createUnreachableDb() })
    const started = performance.now()

    const res = await unreachable.app.request('/api/health')

    expect(performance.now() - started).toBeLessThan(2500)
    expect(res.status).toBe(503)
    const body: unknown = await res.json()
    expect(apiErrorSchema.parse(body)).toEqual({
      error: { code: 'service_unavailable', message: 'Service unavailable.' },
    })
    expect(JSON.stringify(body)).not.toMatch(/10\.255|timeout|ECONN|postgres/i)
    await unreachable.close()
  }, 10_000)
})
