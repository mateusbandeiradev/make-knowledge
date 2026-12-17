export type LogFields = Record<string, unknown>

/** Structured logger: one event name plus fields, never free text with values interpolated. */
export interface Logger {
  info(event: string, fields?: LogFields): void
  warn(event: string, fields?: LogFields): void
  error(event: string, fields?: LogFields): void
  child(bindings: LogFields): Logger
}
