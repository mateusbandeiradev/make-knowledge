import { serve } from '@hono/node-server'
import { loadConfig } from '@make-knowledge/core'
import { createApp } from './app.ts'
import { buildDeps } from './deps.ts'

// After this, in-flight requests are abandoned and the process exits anyway.
const SHUTDOWN_TIMEOUT_MS = 10_000

const config = loadConfig()
const deps = buildDeps(config)
const app = createApp(deps)

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  deps.logger.info('server_started', { port: info.port })
})

let shuttingDown = false

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return
  shuttingDown = true
  deps.logger.info('shutdown_started', { signal })
  setTimeout(() => {
    deps.logger.error('shutdown_timed_out', { timeoutMs: SHUTDOWN_TIMEOUT_MS })
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS).unref()

  // Stops accepting connections at once; the callback runs when in-flight requests are done.
  server.close(() => {
    deps.db.$client
      .end()
      .then(() => {
        deps.logger.info('server_stopped')
        process.exit(0)
      })
      .catch((error: unknown) => {
        deps.logger.error('shutdown_failed', { errorMessage: String(error) })
        process.exit(1)
      })
  })
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
