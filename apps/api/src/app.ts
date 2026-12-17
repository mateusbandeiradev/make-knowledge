import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import type { AppDeps } from './deps.ts'
import { factory } from './factory.ts'
import { apiError, mapHttpException } from './http/errors.ts'
import { requestLogger } from './middleware/request-logger.ts'
import { healthRoutes } from './routes/health.ts'

/** Every request body above this is refused before anything reads it. */
export const MAX_BODY_BYTES = 16 * 1024

export function createApp(deps: AppDeps) {
  const app = factory
    .createApp()
    .use(requestId())
    .use(async (c, next) => {
      c.set('deps', deps)
      c.set('logger', deps.logger.child({ requestId: c.var.requestId }))
      await next()
    })
    .use(requestLogger)
    .use(secureHeaders())
    // Only the request's own origin may send a form-compatible body; JSON needs a CORS
    // preflight, which no origin passes because the API registers no CORS.
    .use(csrf())
    .use(
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) =>
          apiError(c, 413, 'payload_too_large', 'Request body is too large.', {
            params: { maxBytes: MAX_BODY_BYTES },
          }),
      }),
    )
    .route('/api/health', healthRoutes)

  app.notFound((c) => apiError(c, 404, 'route_not_found', 'Route not found.'))

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      // Hono's own response would be plain text, outside the single error format.
      const mapped = mapHttpException(err)
      return apiError(c, mapped.status, mapped.code, mapped.message)
    }
    const logger = c.get('logger') ?? deps.logger
    logger.error('unhandled_error', {
      errorName: err.name,
      errorMessage: err.message,
      stack: err.stack,
    })
    return apiError(c, 500, 'internal_error', 'Internal error.')
  })

  return app
}

export type AppType = ReturnType<typeof createApp>
