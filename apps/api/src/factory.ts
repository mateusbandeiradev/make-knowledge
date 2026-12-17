import type { Logger } from '@make-knowledge/core'
import { createFactory } from 'hono/factory'
import type { AppDeps } from './deps.ts'

export type AppEnv = {
  Variables: {
    requestId: string
    // Bound to the request id, so every line logged during the request carries it.
    logger: Logger
    deps: AppDeps
  }
}

export const factory = createFactory<AppEnv>()
