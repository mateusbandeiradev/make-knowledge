import { apiErrorSchema } from '@make-knowledge/core/schemas'
import { HTTPException } from 'hono/http-exception'
import { afterAll, describe, expect, it } from 'vitest'
import * as z from 'zod'
import { zValidator } from '@hono/zod-validator'
import { validationHook } from '../src/http/errors.ts'
import { createTestApp } from './support/app.ts'

const { app, capture, close } = createTestApp()

// Routes that exist only in this test, on top of the real app, to provoke each failure.
app.get('/api/test/boom', () => {
  throw new Error('secret internal detail at /var/lib/db')
})
app.get('/api/test/teapot', () => {
  throw new HTTPException(418, { message: 'I am a teapot with a secret' })
})
app.post(
  '/api/test/echo',
  zValidator('json', z.strictObject({ name: z.string().min(1).max(10) }), validationHook),
  (c) => c.json({ name: c.req.valid('json').name }, 200),
)

afterAll(async () => {
  await close()
})

const jsonPost = (path: string, body: string, headers: Record<string, string> = {}) =>
  app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  })

async function errorBody(res: Response) {
  return apiErrorSchema.parse(await res.json())
}

describe('createApp', () => {
  it('responds 404 route_not_found for an unknown route', async () => {
    const res = await app.request('/api/does-not-exist')

    expect(res.status).toBe(404)
    expect((await errorBody(res)).error.code).toBe('route_not_found')
  })

  it('responds 500 internal_error without stack or original message on an unhandled exception', async () => {
    const res = await app.request('/api/test/boom')

    expect(res.status).toBe(500)
    const text = await res.text()
    expect(apiErrorSchema.parse(JSON.parse(text))).toEqual({
      error: { code: 'internal_error', message: 'Internal error.' },
    })
    expect(text).not.toContain('secret internal detail')
    expect(text).not.toContain('at ')
    expect(capture.lines()).toContainEqual(expect.objectContaining({ event: 'unhandled_error' }))
  })

  it('responds 413 payload_too_large with maxBytes for a body above 16 KiB', async () => {
    const body = JSON.stringify({ name: 'x'.repeat(16 * 1024) })

    const res = await jsonPost('/api/test/echo', body)

    expect(res.status).toBe(413)
    expect(await errorBody(res)).toEqual({
      error: {
        code: 'payload_too_large',
        message: 'Request body is too large.',
        params: { maxBytes: 16384 },
      },
    })
  })

  it('responds 422 validation_failed with issues for invalid input', async () => {
    const res = await jsonPost('/api/test/echo', JSON.stringify({ name: '', extra: true }))

    expect(res.status).toBe(422)
    const { error } = await errorBody(res)
    expect(error.code).toBe('validation_failed')
    expect(error.issues?.map((issue) => issue.path).sort()).toEqual(['', 'name'])
  })

  it('sends the secure headers and X-Request-Id on success and error responses', async () => {
    const responses = [
      await app.request('/api/health'),
      await app.request('/api/does-not-exist'),
      await app.request('/api/test/boom'),
    ]

    for (const res of responses) {
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
      expect(res.headers.get('Strict-Transport-Security')).not.toBeNull()
      expect(res.headers.get('X-Request-Id')).toMatch(/\S+/)
    }
  })

  it('every error response matches apiErrorSchema', async () => {
    const responses = [
      await app.request('/api/does-not-exist'),
      await app.request('/api/test/boom'),
      await app.request('/api/test/teapot'),
      await jsonPost('/api/test/echo', JSON.stringify({ name: 'x'.repeat(20_000) })),
      await jsonPost('/api/test/echo', JSON.stringify({})),
      await jsonPost('/api/test/echo', '{"name":'),
      await app.request('/api/test/echo', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', Origin: 'https://attacker.example' },
        body: 'name=x',
      }),
    ]

    for (const res of responses) {
      expect(res.status).toBeGreaterThanOrEqual(400)
      expect(res.headers.get('Content-Type')).toMatch(/^application\/json/)
      expect(apiErrorSchema.safeParse(await res.json()).success).toBe(true)
    }
  })

  it('responds 403 forbidden_origin in the error envelope to a form body from another origin', async () => {
    for (const contentType of [
      'application/x-www-form-urlencoded',
      'multipart/form-data; boundary=x',
      'text/plain',
    ]) {
      const res = await app.request('/api/test/echo', {
        method: 'POST',
        headers: { 'Content-Type': contentType, Origin: 'https://attacker.example' },
        body: 'name=x',
      })

      expect(res.status).toBe(403)
      expect(res.headers.get('Content-Type')).toMatch(/^application\/json/)
      expect(await errorBody(res)).toEqual({
        error: { code: 'forbidden_origin', message: 'Cross-origin form request refused.' },
      })
    }
  })

  it('responds 422 validation_failed in the error envelope to malformed JSON in a validated body', async () => {
    const res = await jsonPost('/api/test/echo', '{"name":')

    expect(res.status).toBe(422)
    expect(res.headers.get('Content-Type')).toMatch(/^application\/json/)
    expect((await errorBody(res)).error.code).toBe('validation_failed')
  })

  it('responds with the status of any other HTTPException in the error envelope', async () => {
    const res = await app.request('/api/test/teapot')

    expect(res.status).toBe(418)
    const text = await res.text()
    expect(apiErrorSchema.safeParse(JSON.parse(text)).success).toBe(true)
    expect(text).not.toContain('secret')
  })
})
