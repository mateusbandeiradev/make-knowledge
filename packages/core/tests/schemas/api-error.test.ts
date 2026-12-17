import { describe, expect, it } from 'vitest'
import { apiErrorCodes, apiErrorSchema } from '../../src/schemas/api-error.ts'

describe('apiErrorSchema', () => {
  it('accepts the error envelope with params and issues', () => {
    const envelope = {
      error: {
        code: 'validation_failed',
        message: 'Invalid input.',
        params: { maxBytes: 16384, field: 'email' },
        issues: [{ path: 'email', code: 'invalid_format', message: 'Invalid email address' }],
      },
    }

    expect(apiErrorSchema.parse(envelope)).toEqual(envelope)
  })

  it('rejects an envelope without code', () => {
    expect(apiErrorSchema.safeParse({ error: { message: 'No code.' } }).success).toBe(false)
    expect(apiErrorSchema.safeParse({ error: { code: 'made_up', message: 'x' } }).success).toBe(
      false,
    )
  })

  it('accepts forbidden_origin as an error code', () => {
    expect(apiErrorCodes).toHaveLength(13)
    expect(
      apiErrorSchema.safeParse({ error: { code: 'forbidden_origin', message: 'Refused.' } })
        .success,
    ).toBe(true)
  })
})
