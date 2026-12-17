import * as z from 'zod'

/** E-mail as typed by a person: surrounding spaces and letter case never make a different account. */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())
