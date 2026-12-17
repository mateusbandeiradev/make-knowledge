import { boolean, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { timestamps } from './columns.ts'

export const userRole = pgEnum('user_role', ['admin', 'member'])

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Stored already normalized (trimmed, lower case); the unique index relies on it.
    email: text('email').notNull(),
    role: userRole('role').notNull().default('member'),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email)],
)

// The local credential lives apart from the account, so other ways of
// authenticating can be added later as sibling tables.
export const userPasswords = pgTable('user_passwords', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  // PHC string: algorithm, parameters, salt and derived key; never the password.
  passwordHash: text('password_hash').notNull(),
  mustChange: boolean('must_change').notNull().default(false),
  changedAt: timestamp('changed_at', { withTimezone: true, mode: 'date' }).notNull(),
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
