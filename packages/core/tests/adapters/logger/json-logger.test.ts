import { describe, expect, it } from 'vitest'
import { createJsonLogger } from '../../../src/adapters/logger/json-logger.ts'

function collect() {
  const written: string[] = []
  return { written, logger: createJsonLogger((line) => written.push(line)) }
}

describe('createJsonLogger', () => {
  it('writes one JSON line per event with time, level and event', () => {
    const { written, logger } = collect()

    logger.info('server_started', { port: 3000 })
    logger.warn('slow_query')
    logger.error('request_failed', { status: 500 })

    expect(written).toHaveLength(3)
    for (const line of written) expect(line.endsWith('\n')).toBe(true)
    const [started, slow, failed] = written.map(
      (line) => JSON.parse(line) as Record<string, unknown>,
    )
    expect(started).toMatchObject({ level: 'info', event: 'server_started', port: 3000 })
    expect(slow).toMatchObject({ level: 'warn', event: 'slow_query' })
    expect(failed).toMatchObject({ level: 'error', event: 'request_failed', status: 500 })
    expect(Number.isNaN(Date.parse(String(started?.time)))).toBe(false)
  })

  it('keeps time, level and event when a field uses the same names', () => {
    const { written, logger } = collect()

    logger.info('real_event', { event: 'spoofed', level: 'error', time: 'never' })

    const line = JSON.parse(written[0] ?? '{}') as Record<string, unknown>
    expect(line).toMatchObject({ event: 'real_event', level: 'info' })
    expect(line.time).not.toBe('never')
  })

  it('carries child bindings into every line', () => {
    const { written, logger } = collect()
    const child = logger.child({ requestId: 'req-1' }).child({ userId: 'user-1' })

    child.info('first')
    child.warn('second', { extra: true })
    logger.info('parent')

    const lines = written.map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(lines[0]).toMatchObject({ event: 'first', requestId: 'req-1', userId: 'user-1' })
    expect(lines[1]).toMatchObject({
      event: 'second',
      requestId: 'req-1',
      userId: 'user-1',
      extra: true,
    })
    expect(lines[2]).not.toHaveProperty('requestId')
  })
})
