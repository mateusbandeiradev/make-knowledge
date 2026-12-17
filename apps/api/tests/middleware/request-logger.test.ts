import { afterAll, describe, expect, it } from 'vitest'
import { createTestApp } from '../support/app.ts'

const { app, capture, close } = createTestApp()

afterAll(async () => {
  await close()
})

describe('requestLogger', () => {
  it('logs one JSON line with requestId, method, path without query, status and duration', async () => {
    const res = await app.request('/api/health?probe=1')

    const requests = capture.lines().filter((line) => line.event === 'request')
    expect(requests).toHaveLength(1)
    const [line] = requests
    expect(line).toMatchObject({
      level: 'info',
      event: 'request',
      requestId: res.headers.get('X-Request-Id'),
      method: 'GET',
      path: '/api/health',
      status: 200,
    })
    expect(typeof line?.time).toBe('string')
    expect(typeof line?.durationMs).toBe('number')
    expect(Object.keys(line ?? {}).sort()).toEqual(
      ['durationMs', 'event', 'level', 'method', 'path', 'requestId', 'status', 'time'].sort(),
    )
  })

  it('never logs body, cookie, authorization header or query string', async () => {
    await app.request('/api/does-not-exist?token=query-secret', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'mk_session=cookie-secret',
        Authorization: 'Bearer authorization-secret',
      },
      body: JSON.stringify({ password: 'body-secret' }),
    })

    const text = capture.text()
    expect(text).toContain('"event":"request"')
    for (const secret of ['query-secret', 'cookie-secret', 'authorization-secret', 'body-secret']) {
      expect(text).not.toContain(secret)
    }
  })
})
