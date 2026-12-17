import { factory } from '../factory.ts'

/**
 * One line per request: method, path without the query string, status and duration.
 * Body, cookies and headers are never read here, so they cannot reach the log.
 */
export const requestLogger = factory.createMiddleware(async (c, next) => {
  const startedAt = performance.now()
  await next()
  c.var.logger.info('request', {
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs: Math.round(performance.now() - startedAt),
  })
})
