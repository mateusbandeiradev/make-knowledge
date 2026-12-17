import { afterAll, describe, expect, it } from 'vitest'
import { createDb } from '../../../src/db/client.ts'
import { health } from '../../../src/services/health/index.ts'
import { createCaptureLogger } from '../../../src/testing/capture-logger.ts'
import { createTestDb } from '../../../src/testing/db.ts'

const db = createTestDb()

afterAll(async () => {
  await db.$client.end()
})

describe('health.check', () => {
  it('reports ok when the database answers', async () => {
    expect(await health.check({ db })).toEqual({ ok: true, value: undefined })
  })

  it('reports unavailable within 2 seconds when the database is unreachable', async () => {
    // A non-routable address never answers, so only the 2 second cap can end the check
    // before the 5 second connection timeout.
    const unreachable = createDb(
      { databaseUrl: 'postgres://user:pass@10.255.255.1:5432/unreachable_test' },
      createCaptureLogger().logger,
    )
    const started = performance.now()

    const result = await health.check({ db: unreachable })

    const elapsed = performance.now() - started
    expect(result).toEqual({ ok: false, error: 'unavailable' })
    expect(elapsed).toBeLessThan(2500)
    await unreachable.$client.end()
  }, 10_000)
})
