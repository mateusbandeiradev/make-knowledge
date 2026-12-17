# Getting started

This guide takes a fresh clone to a running API with its first administrator.

## Prerequisites

- **Node.js 24.12 or later.** The API runs its TypeScript sources directly on Node (type stripping), and
  passwords are hashed with the Argon2id built into `node:crypto`.
- **pnpm 12.** The exact version is pinned in the `packageManager` field of `package.json`; with Corepack
  enabled (`corepack enable`), the right one is used automatically.
- **PostgreSQL 17**, reachable from where the API runs, with one database per environment:
  - `make_knowledge` for development (`.env`);
  - `make_knowledge_test` for the Vitest suite (`.env.testing`); the suite refuses any database whose name
    does not end in `_test`, because it empties every table before each test;
  - `make_knowledge_e2e` for the browser tests (`.env.e2e`).

  Create the databases once; the tables are created by the migrations, never by hand.

## Environment files

Configuration is read from files loaded by Node itself (`node --env-file=...`). Nothing else injects it:
a variable already present in the process environment wins over the file, so do not export application
variables in your shell or container.

```bash
cp .env.example .env
cp .env.testing.example .env.testing
cp .env.e2e.example .env.e2e
```

In `.env`, fill in the two secrets, each at least 32 characters long. Generate each one with:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

- `SESSION_SECRET` signs the session cookie.
- `TWO_FACTOR_ENCRYPTION_KEY` encrypts the two-factor secrets at rest; changing it later invalidates every
  enrolled second factor.

Point `DATABASE_URL` at your development database. The other variables have working defaults:

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `3000` | Port the API listens on |
| `APP_URL` | (required) | Public address of the app; an `https:` address turns on secure cookies |
| `TRUST_PROXY` | `false` | Set to `true` only behind a reverse proxy, so the client address comes from `X-Forwarded-For` |
| `PASSWORD_HASH_MEMORY_KIB` | `19456` | Argon2id memory cost; production refuses less than 19456 |
| `PASSWORD_HASH_PASSES` | `2` | Argon2id passes; production refuses less than 2 |
| `PASSWORD_HASH_PARALLELISM` | `1` | Argon2id lanes |

If a variable is missing or invalid, the API and the commands refuse to start and list the variable names
and the problems, never their values.

## Install and migrate

```bash
pnpm install
pnpm db:migrate
```

`pnpm db:migrate` applies the migrations in `packages/core/drizzle/` to the database of `.env`. Running it
again is harmless: applied migrations are skipped.

## Create the first administrator

```bash
pnpm --filter @make-knowledge/api admin:create --email admin@example.com
```

The command creates an administrator with a random temporary password and prints that password **once**,
on standard output. It is not stored anywhere in plain text and is never logged, so copy it now. The
password must be changed at the first sign-in.

| Exit code | Meaning |
|---|---|
| `0` | The administrator was created |
| `1` | Invalid e-mail, unknown option or invalid environment; nothing was written |
| `2` | Refused: an administrator already exists, or the e-mail is already registered; nothing was written |

There is no option to choose the password, and the command refuses to create a second administrator.

## Start the API

```bash
pnpm dev
```

The API listens on `PORT` (3000 by default) and restarts when a source file changes. Check it with:

```bash
curl http://localhost:3000/api/health
# {"status":"ok"}
```

`GET /api/health` answers `503` with the code `service_unavailable` when the database does not respond
within 2 seconds. Each request is logged as one JSON line on standard output. On `SIGTERM` or `SIGINT`
(Ctrl+C), the API stops accepting connections, finishes the requests in progress, closes the database pool
and exits within 10 seconds.

## Checks

```bash
pnpm test          # Vitest, against the make_knowledge_test database
pnpm ci:check      # types, lint, formatting and tests: the same gate the CI runs
```
