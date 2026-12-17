import type { LogFields, Logger } from '../../ports/logger.ts'

type Level = 'info' | 'warn' | 'error'

function writeToStdout(line: string): void {
  process.stdout.write(line)
}

/** Writes one JSON object per line; bindings from `child` go into every line. */
export function createJsonLogger(write: (line: string) => void = writeToStdout): Logger {
  return withBindings(write, {})
}

function withBindings(write: (line: string) => void, bindings: LogFields): Logger {
  const log = (level: Level, event: string, fields: LogFields = {}) => {
    const time = new Date().toISOString()
    // Fields cannot overwrite the fixed keys, which also stay first in the line.
    const entry: LogFields = { time, level, event }
    for (const [key, value] of Object.entries({ ...bindings, ...fields })) {
      if (!(key in entry)) entry[key] = value
    }
    write(`${JSON.stringify(entry)}\n`)
  }
  return {
    info: (event, fields) => log('info', event, fields),
    warn: (event, fields) => log('warn', event, fields),
    error: (event, fields) => log('error', event, fields),
    child: (more) => withBindings(write, { ...bindings, ...more }),
  }
}
