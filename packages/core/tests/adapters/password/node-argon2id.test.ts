import { describe, expect, it } from 'vitest'
import { createNodeArgon2idHasher } from '../../../src/adapters/password/node-argon2id.ts'

// Low cost keeps the suite fast; the production minimum is enforced by loadConfig.
const params = { memoryKib: 1024, passes: 1, parallelism: 1 }
const hasher = createNodeArgon2idHasher(params)

describe('createNodeArgon2idHasher', () => {
  it('stores a PHC string with algorithm, parameters and salt', async () => {
    const stored = await hasher.hash('correct horse battery staple')

    expect(stored).toMatch(
      /^\$argon2id\$v=19\$m=1024,t=1,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    )
    expect(stored).not.toContain('correct horse')
  })

  it('produces different hashes for the same password', async () => {
    const first = await hasher.hash('same password twice')
    const second = await hasher.hash('same password twice')

    expect(first).not.toBe(second)
  })

  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hasher.hash('the right password')

    expect(await hasher.verify(stored, 'the right password')).toEqual({
      ok: true,
      needsRehash: false,
    })
    expect(await hasher.verify(stored, 'the wrong password')).toEqual({ ok: false })
  })

  it('returns not ok for a malformed hash without throwing', async () => {
    const malformed = [
      '',
      'plain-text',
      '$argon2i$v=19$m=1024,t=1,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaA',
      '$argon2id$v=16$m=1024,t=1,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA',
      '$argon2id$v=19$m=abc,t=1,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA',
      '$argon2id$v=19$m=4,t=1,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA',
      '$argon2id$v=19$m=1024,t=0,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA',
      '$argon2id$v=19$m=1024,t=1,p=1$c2FsdA$aGFzaGhhc2hoYXNoaGFzaA',
      '$argon2id$v=19$m=1024,t=1,p=1$c2FsdHNhbHRzYWx0c2FsdA$',
    ]

    for (const stored of malformed) {
      expect(await hasher.verify(stored, 'any password')).toEqual({ ok: false })
    }
  })

  it('flags needsRehash for a hash made with older parameters', async () => {
    const older = await createNodeArgon2idHasher({ ...params, memoryKib: 512 }).hash('a password')

    expect(await hasher.verify(older, 'a password')).toEqual({ ok: true, needsRehash: true })
    expect(await hasher.verify(older, 'not the password')).toEqual({ ok: false })
  })
})
