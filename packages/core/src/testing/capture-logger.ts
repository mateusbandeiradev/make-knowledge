import { createJsonLogger } from '../adapters/logger/json-logger.ts'
import type { Logger } from '../ports/logger.ts'

/** A real JSON logger whose output stays in memory, so tests can search it. */
export function createCaptureLogger(): {
  logger: Logger
  lines: () => Array<Record<string, unknown>>
  text: () => string
} {
  const written: string[] = []
  return {
    logger: createJsonLogger((line) => written.push(line)),
    lines: () => written.map((line) => JSON.parse(line) as Record<string, unknown>),
    text: () => written.join(''),
  }
}
