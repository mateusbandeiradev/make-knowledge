import type { ApiError, ApiErrorCode, ApiErrorIssue } from '@make-knowledge/core/schemas'
import type { Context } from 'hono'
import type { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

type ApiErrorExtra = {
  params?: Record<string, string | number>
  issues?: ApiErrorIssue[]
}

/**
 * The single error response of the API. `code` is the stable key the panel
 * translates; `message` is English for debugging and is never shown.
 */
export function apiError<S extends ContentfulStatusCode>(
  c: Context,
  status: S,
  code: ApiErrorCode,
  message: string,
  extra: ApiErrorExtra = {},
) {
  const body: ApiError = {
    error: {
      code,
      message,
      ...(extra.params && { params: extra.params }),
      ...(extra.issues && { issues: extra.issues }),
    },
  }
  return c.json(body, status)
}

type ValidationResult =
  | { success: true }
  | {
      success: false
      error: {
        issues: ReadonlyArray<{ path: readonly PropertyKey[]; code: string; message: string }>
      }
    }

/** Third argument of `zValidator`: a failed validation becomes 422 `validation_failed`. */
export function validationHook(result: ValidationResult, c: Context) {
  if (result.success) return undefined
  // Only the path, the Zod code and its default English message: never the submitted value.
  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    code: issue.code,
    message: issue.message,
  }))
  return apiError(c, 422, 'validation_failed', 'Invalid input.', { issues })
}

type ExceptionMapping = { status: ContentfulStatusCode; code: ApiErrorCode; message: string }

/**
 * Hono's own exceptions carry plain-text bodies; they are mapped by status to the
 * single format. The validator throws 400 for a body it cannot parse (malformed
 * JSON, unusable content type), which is reported as a validation failure, and
 * `csrf()` is the only middleware of the app that throws 403.
 */
const mappedStatuses: Partial<Record<number, ExceptionMapping>> = {
  400: { status: 422, code: 'validation_failed', message: 'Invalid input.' },
  401: { status: 401, code: 'unauthenticated', message: 'Missing or expired session.' },
  403: { status: 403, code: 'forbidden_origin', message: 'Cross-origin form request refused.' },
  404: { status: 404, code: 'route_not_found', message: 'Route not found.' },
  413: { status: 413, code: 'payload_too_large', message: 'Request body is too large.' },
  422: { status: 422, code: 'validation_failed', message: 'Invalid input.' },
  429: { status: 429, code: 'too_many_attempts', message: 'Too many attempts.' },
  503: { status: 503, code: 'service_unavailable', message: 'Service unavailable.' },
}

export function mapHttpException(err: HTTPException): ExceptionMapping {
  return (
    mappedStatuses[err.status] ?? {
      status: err.status,
      code: 'internal_error',
      message: 'Request failed.',
    }
  )
}
