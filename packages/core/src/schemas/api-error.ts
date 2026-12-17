import * as z from 'zod'

/** Stable error codes of the API. The panel translates each one; `message` is never shown. */
export const apiErrorCodes = [
  'validation_failed',
  'unauthenticated',
  'invalid_credentials',
  'invalid_two_factor_code',
  'too_many_attempts',
  'password_too_short',
  'password_reused',
  'invalid_current_password',
  'payload_too_large',
  'route_not_found',
  'forbidden_origin',
  'service_unavailable',
  'internal_error',
] as const

export type ApiErrorCode = (typeof apiErrorCodes)[number]

export const apiErrorIssueSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string(),
})

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(apiErrorCodes),
    // English, for whoever debugs; never displayed to the user.
    message: z.string(),
    params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    issues: z.array(apiErrorIssueSchema).optional(),
  }),
})

export type ApiError = z.infer<typeof apiErrorSchema>
export type ApiErrorIssue = z.infer<typeof apiErrorIssueSchema>
