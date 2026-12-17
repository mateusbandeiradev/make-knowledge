import { sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import type { Result } from '../../result.ts'

const HEALTH_TIMEOUT_MS = 2000

/**
 * Answers whether the database responds within 2 seconds. The cap sits below the
 * pool's connection timeout, so an unreachable database is reported quickly.
 */
export async function check(deps: { db: Database }): Promise<Result<void, 'unavailable'>> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), HEALTH_TIMEOUT_MS)
  })
  const query = deps.db.execute(sql`SELECT 1`).then(
    () => 'answered' as const,
    () => 'failed' as const,
  )
  try {
    const outcome = await Promise.race([query, timeout])
    return outcome === 'answered'
      ? { ok: true, value: undefined }
      : { ok: false, error: 'unavailable' }
  } finally {
    clearTimeout(timer)
  }
}
