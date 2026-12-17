import { describe, expect, it } from 'vitest'
import { emailSchema } from '../../src/schemas/auth.ts'

describe('emailSchema', () => {
  it('trims and lowercases the email', () => {
    expect(emailSchema.parse('  Admin@Example.COM ')).toBe('admin@example.com')
  })

  it('rejects an email longer than 254 characters', () => {
    const label = (char: string) => char.repeat(60)
    const withinLimit = `${'a'.repeat(64)}@${label('b')}.${label('c')}.example.com`
    const tooLong = `${'a'.repeat(64)}@${label('b')}.${label('c')}.${label('d')}.example.com`

    expect(tooLong.length).toBeGreaterThan(254)
    expect(emailSchema.safeParse(withinLimit).success).toBe(true)
    expect(emailSchema.safeParse(tooLong).success).toBe(false)
  })

  it('rejects an invalid email', () => {
    for (const value of ['', 'not-an-email', 'a@', '@example.com', 'a b@example.com']) {
      expect(emailSchema.safeParse(value).success).toBe(false)
    }
  })
})
