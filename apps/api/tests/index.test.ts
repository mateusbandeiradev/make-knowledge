import { spawn, type ChildProcess } from 'node:child_process'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { createCaptureLogger, createTestDb } from '@make-knowledge/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'

const entryPoint = fileURLToPath(new URL('../src/index.ts', import.meta.url))
const children: ChildProcess[] = []

afterEach(() => {
  for (const child of children.splice(0)) child.kill('SIGKILL')
})

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') resolve(address.port)
        else reject(new Error('no port'))
      })
    })
  })
}

type Started = {
  child: ChildProcess
  port: number
  events: string[]
  exited: Promise<number | null>
}

/** Starts the API from its TypeScript source, with the test environment loaded by Vitest. */
async function startApi(): Promise<Started> {
  const port = await freePort()
  const child = spawn(process.execPath, [entryPoint], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.push(child)
  const events: string[] = []
  let output = ''
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve))
  const ready = new Promise<void>((resolve, reject) => {
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      const lines = output.split('\n')
      output = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('{')) continue
        const event = (JSON.parse(line) as { event?: string }).event
        if (event) events.push(event)
        if (event === 'server_started') resolve()
      }
    })
    void exited.then((code) => reject(new Error(`API exited early with code ${code}`)))
  })
  await ready
  return { child, port, events, exited }
}

function get(port: number, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, agent: false }, (res) => {
      let body = ''
      res.on('data', (chunk: Buffer) => (body += chunk.toString()))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('API entry point', () => {
  it('starts from the TypeScript source importing the core package and answers the health route', async () => {
    const { port } = await startApi()

    const res = await get(port, '/api/health')

    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ status: 'ok' })
  }, 20_000)

  it('stays up when the database terminates its idle connection, logs the code and reconnects', async () => {
    const admin = createTestDb(undefined, createCaptureLogger().logger)
    const backends = async () => {
      const result = await admin.$client.query<{ pid: number }>(
        'SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()',
      )
      return result.rows.map((row) => row.pid)
    }
    try {
      const before = new Set(await backends())
      const { child, port, events } = await startApi()
      expect((await get(port, '/api/health')).status).toBe(200)

      // Database test files run one at a time, so the new backends belong to the API.
      const apiBackends = (await backends()).filter((pid) => !before.has(pid))
      expect(apiBackends.length).toBeGreaterThan(0)
      await admin.$client.query('SELECT pg_terminate_backend(pid) FROM unnest($1::int[]) AS pid', [
        apiBackends,
      ])

      await vi.waitFor(() => expect(events).toContain('db_idle_client_error'))
      expect(child.exitCode).toBeNull()
      const res = await get(port, '/api/health')
      expect(res.status).toBe(200)
      expect(JSON.parse(res.body)).toEqual({ status: 'ok' })
    } finally {
      await admin.$client.end()
    }
  }, 20_000)

  it('stops accepting connections, finishes in-flight requests, closes the pool and exits within 10 seconds on SIGTERM', async () => {
    const { child, port, events, exited } = await startApi()

    // A request whose body is still arriving keeps the request in flight.
    const inFlight = new Promise<number>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/health',
          method: 'POST',
          agent: false,
          headers: { 'Content-Type': 'application/json', Connection: 'close' },
        },
        (res) => {
          res.resume()
          res.on('end', () => resolve(res.statusCode ?? 0))
        },
      )
      req.on('error', reject)
      req.write('{"slow":')
      setTimeout(() => req.end('true}'), 1500)
    })
    await wait(300)
    const signalledAt = performance.now()

    child.kill('SIGTERM')
    await wait(300)

    await expect(get(port, '/api/health')).rejects.toMatchObject({ code: 'ECONNREFUSED' })
    expect(await inFlight).toBe(404)
    expect(await exited).toBe(0)
    expect(performance.now() - signalledAt).toBeLessThan(10_000)
    expect(events).toEqual(
      expect.arrayContaining(['server_started', 'shutdown_started', 'server_stopped']),
    )
    expect(events.indexOf('server_stopped')).toBeGreaterThan(events.indexOf('shutdown_started'))
  }, 30_000)
})
