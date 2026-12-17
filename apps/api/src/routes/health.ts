import { health } from '@make-knowledge/core'
import { factory } from '../factory.ts'
import { apiError } from '../http/errors.ts'

export const healthRoutes = factory.createApp().get('/', async (c) => {
  const result = await health.check({ db: c.var.deps.db })
  if (!result.ok) return apiError(c, 503, 'service_unavailable', 'Service unavailable.')
  return c.json({ status: 'ok' } as const, 200)
})
