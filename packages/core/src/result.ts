/** Outcome of an operation whose expected failures are part of its contract. */
export type Result<T, E extends string> = { ok: true; value: T } | { ok: false; error: E }
