import { argon2, randomBytes, timingSafeEqual } from 'node:crypto'
import type { AppConfig } from '../../config/load-config.ts'
import type { PasswordHasher } from '../../ports/password-hasher.ts'

type Params = AppConfig['passwordHash']

const SALT_BYTES = 16
const KEY_BYTES = 32
const ARGON2_VERSION = 19

// PHC string format, base64 without padding: $argon2id$v=19$m=<KiB>,t=<passes>,p=<lanes>$<salt>$<key>
const PHC_PATTERN =
  /^\$argon2id\$v=(\d+)\$m=(\d{1,10}),t=(\d{1,10}),p=(\d{1,8})\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/

type StoredHash = { params: Params; salt: Buffer; key: Buffer }

function derive(password: string, salt: Buffer, params: Params, tagLength: number) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        memory: params.memoryKib,
        passes: params.passes,
        parallelism: params.parallelism,
        tagLength,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    )
  })
}

const toBase64 = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '')

function encode({ params, salt, key }: StoredHash): string {
  const cost = `m=${params.memoryKib},t=${params.passes},p=${params.parallelism}`
  return ['', 'argon2id', `v=${ARGON2_VERSION}`, cost, toBase64(salt), toBase64(key)].join('$')
}

/** Parses a stored hash, rejecting anything Argon2 itself would refuse to run with. */
function decode(stored: string): StoredHash | null {
  const match = PHC_PATTERN.exec(stored)
  if (!match) return null
  const [, version, memory, passes, parallelism, salt, key] = match
  const params = {
    memoryKib: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  }
  const saltBytes = Buffer.from(salt ?? '', 'base64')
  const keyBytes = Buffer.from(key ?? '', 'base64')
  const valid =
    Number(version) === ARGON2_VERSION &&
    params.parallelism >= 1 &&
    params.passes >= 1 &&
    params.memoryKib >= 8 * params.parallelism &&
    params.memoryKib <= 2 ** 32 - 1 &&
    saltBytes.length >= 8 &&
    keyBytes.length >= 4
  return valid ? { params, salt: saltBytes, key: keyBytes } : null
}

const sameParams = (a: Params, b: Params) =>
  a.memoryKib === b.memoryKib && a.passes === b.passes && a.parallelism === b.parallelism

/**
 * Argon2id from `node:crypto`, always through the asynchronous variant so a hash
 * never blocks the event loop. New hashes use the current parameters; verification
 * uses the ones stored with the hash and reports when they are outdated.
 */
export function createNodeArgon2idHasher(params: Params): PasswordHasher {
  return {
    async hash(password) {
      const salt = randomBytes(SALT_BYTES)
      const key = await derive(password, salt, params, KEY_BYTES)
      return encode({ params, salt, key })
    },

    async verify(hash, password) {
      const stored = decode(hash)
      if (!stored) return { ok: false }
      const key = await derive(password, stored.salt, stored.params, stored.key.length)
      if (key.length !== stored.key.length || !timingSafeEqual(key, stored.key)) {
        return { ok: false }
      }
      return { ok: true, needsRehash: !sameParams(stored.params, params) }
    },
  }
}
