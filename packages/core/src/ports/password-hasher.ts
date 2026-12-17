export type PasswordVerification = { ok: true; needsRehash: boolean } | { ok: false }

export interface PasswordHasher {
  /** Returns a self-describing string: algorithm, parameters, salt and derived key. */
  hash(password: string): Promise<string>
  /** Never throws for a wrong password or a malformed stored value: both are `ok: false`. */
  verify(hash: string, password: string): Promise<PasswordVerification>
}
