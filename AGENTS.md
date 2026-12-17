# Make Knowledge

A knowledge base of codebases for AI agents. Each registered **codebase** receives documents (files,
ADRs, decisions, maps, lessons, snippets and user-defined types), which are split into chunks, embedded
and queried through **hybrid search** (vector + full-text, with reranking). Agents reach it through
**one MCP server per codebase**, authenticated by a Bearer token that resolves the codebase. The web
panel is used to register codebases, read the indexed documents and manage access.

This file records what has already been decided and the structure the code follows. The product does
not call a language model at runtime: only embeddings and reranking. First steps for whoever installs
it are in `docs/getting-started.md`.

## Decided scope

| Topic | Decision |
|---|---|
| Login | E-mail and password with two-factor authentication (TOTP). No open sign-up, no social login and no corporate SSO; OAuth providers may come later |
| Users | An administrator creates other users and grants them access to codebases; the first administrator is created by an install command |
| MCP token | Each user generates their own key for the codebases they can access |
| Panel | Read-only view of the records: indexed documents and chunks are browsed, not edited, in the panel |
| Document types | A default set aimed at codebases, plus user-defined types |
| Embeddings | Voyage or OpenAI; a local model when configured |
| Rerank | Voyage, Cohere or a local model |
| Languages | The product ships in Brazilian Portuguese and English from the first screen |
| Out of the first version | Per-codebase cost cap and social login. LGPD (export and anonymize) and the audit log come later |

## Stack

| Layer | Choice |
|---|---|
| Language and runtime | TypeScript, Node 24, pnpm |
| HTTP | Hono |
| Database | PostgreSQL 17 + pgvector (extensions are enabled per database, by the migration) |
| ORM and migrations | Drizzle (drizzle-kit) |
| Ingestion queue | pg-boss, inside Postgres. The project does not use Redis |
| Panel (frontend) | React 19 + Vite + Tailwind v4 + shadcn/ui, an SPA that consumes the API through Hono's typed client. Dark-first theme; brand assets in `apps/web/public` and fonts in `apps/web/src/assets/fonts` |
| Repository | pnpm monorepo: `apps/api`, `apps/worker`, `apps/web`, `packages/core` |
| Tests | Vitest (backend and frontend); Playwright + axe for the panel in the browser |
| Input validation | Zod at every boundary (HTTP, MCP tool, job, provider, environment variables) |
| Codebase graph | graphify (`graphifyy` on PyPI); local AST through tree-sitter, no API key; output in `graphify-out/` (gitignored) |

## Layout

| Where | What |
|---|---|
| `apps/api` (`@make-knowledge/api`) | Hono API: panel routes, login with two-factor authentication and the per-codebase MCP server |
| `apps/worker` (`@make-knowledge/worker`) | pg-boss handlers: ingestion (chunk → embedding → storage) and reindexing |
| `apps/web` (`@make-knowledge/web`) | React 19 + Vite panel |
| `packages/core` (`@make-knowledge/core`) | Domain, Drizzle schema, ports (embeddings, rerank), hybrid search, chunking |
| `tests/arch` | Architecture tests (boundaries between packages) |
| `docs/` | Product documentation |

### Internal structure of each package

| Package | Structure |
|---|---|
| `packages/core` | `src/config/` (`loadConfig`, `AppConfig`: the only place that reads the environment); `src/db/` (`client.ts` with `createDb` and the pool timeouts, `migrate.ts`, `run-migrations.ts`, `schema/{auth,columns,index}.ts`); `src/schemas/` (Zod schemas and `api-error.ts`; they import only `zod` and other schemas, so the panel can import them); `src/services/<area>/` (domain services, e.g. `auth`, `health`); `src/ports/` (`logger.ts`, `password-hasher.ts`; `totp.ts` and `clock.ts` arrive with two-factor sign-in); `src/adapters/<port>/` (`logger/json-logger.ts`, `password/node-argon2id.ts`); `src/result.ts`; `src/testing/` (test database, factories, capture logger; test code only); `drizzle/` (generated migrations, versioned). Entry points in `exports`: `.` (server), `./schemas` (browser-safe), `./testing` (tests only) |
| `apps/api` | `src/index.ts` (start-up and graceful shutdown), `src/app.ts` (`createApp`, `AppType`), `src/factory.ts` (`AppEnv`), `src/deps.ts` (`AppDeps`, `buildDeps`), `src/routes/<area>.ts` (one sub-app per area, thin), `src/middleware/`, `src/http/errors.ts` (`apiError`, `validationHook`), `src/cli/` (server commands such as `create-admin.ts`); `tests/` mirrors `src/` |
| `apps/web` | Created with the panel: `src/{main.tsx,router.tsx,index.css}`, `src/routes/`, `src/components/`, `src/queries/`, `src/i18n/`, `src/lib/`; `tests/` (Vitest) and `e2e/` (Playwright) |
| `tests/arch` | `boundaries.test.ts` (import and usage rules, each with a positive control) and `support/imports.ts` (reads imports through the TypeScript AST) |

- TypeScript runs directly on Node 24 (type stripping): relative imports carry the `.ts` extension, only
  erasable syntax is allowed (no `enum`, no parameter properties) and `pnpm types:check` is the only type check.
- Routes, commands and (later) jobs and MCP tools are thin: they call the services of `packages/core`.
- Every API error has the single shape `{ error: { code, message, params?, issues? } }` (`apiErrorSchema`);
  `code` is stable and translated by the panel, `message` is English for debugging and is never shown.

**Security invariant:** in MCP tools, the codebase **always comes from the token**, never from the input.

## Development environment

Devcontainer in `.devcontainer/` on top of the shared infrastructure in `/root/dev-infra` (start it
first with `cd /root/dev-infra && make up`). The container has no Postgres of its own.
`.devcontainer/` is **local to the maintainer's machine and gitignored** (it holds `.devcontainer/.env`
with the MCP token): a fresh clone does not have it, and the table and commands below describe that
local setup.

| Item | Value |
|---|---|
| App | `http://make-knowledge.localhost` (Traefik, port 3000 in the container); code in `/var/www/make-knowledge` |
| Panel in development | Port 5180 reserved on the host |
| Postgres | `postgres17:5432`, `devuser`/`devpass`; databases `make_knowledge` (dev), `make_knowledge_test` (Vitest) and `make_knowledge_e2e` (Playwright) |
| Tools | Claude Code (native binary), GitHub CLI with the host credentials (read-only), graphify, ripgrep, Playwright's Chromium (`chromium-no-sandbox`) |

- **Application configuration lives in `.env`, `.env.testing` and `.env.e2e`**, loaded by Node
  (`--env-file`). `docker-compose.yml` does not inject database or provider settings: a compose variable
  wins over the file, and the tests would end up using the development database.
- `.env`, `.env.testing` and `.env.e2e` are gitignored and are created from their `.example` files.
- `bash .devcontainer/post-create.sh` (local, not versioned) is idempotent: git credential, `.env`
  files, infrastructure check, dependencies and the codebase graph.

## Tests

- **They run on Postgres (`make_knowledge_test`), never on SQLite or an in-memory database:** the
  domain depends on pgvector and on Postgres full-text search.
- **No test calls an external provider:** `.env.testing` uses fake, deterministic embeddings and no
  rerank. Tests log in with seeded users and generate the second-factor code from the seeded secret.
- **Browser tests** (Playwright) use the `make_knowledge_e2e` database and `.env.e2e`, separate from
  the Vitest suite.
- **CI** (`.github/workflows/ci.yml`) runs `pnpm ci:check` on every pull request and on pushes to `main`.
  Browser tests (`pnpm e2e`) are **not** part of CI: they run only locally, in the dev container.
- **`tests/arch`** holds the architecture rules and runs in full on every slice.
- Every feature or bugfix follows TDD: **failing test (RED) → minimal implementation (GREEN) → refactor**.

## Communication and conventions (mandatory)

- **Language with the user:** Brazilian Portuguese (pt-BR), with correct and complete accents.
- **No emojis** in replies, summaries, comments, commits, PRs or any generated text.
- **Everything in the repository is written in English:** identifiers (variables, functions, classes,
  types, enums, migrations, tables, columns, routes, configuration keys), **code comments and
  documentation comments** (inline, JSDoc, SQL, YAML, shell), test names and descriptions, error and log
  messages, commit messages, PR titles and descriptions, branch names, `AGENTS.md` and `CLAUDE.md`.
- **Portuguese is used only in development artifacts** (PRD, diagnosis, SPEC, sprint) **and in the
  artifacts agents deliver** (implementation reports, audits, reviews, interface records).
- **Code comments never reference planning artifacts:** no PRD, SPEC or sprint, and none of their
  identifiers (`SPEC 004`, `CA-03`, `RF-12`, `T-07`, `slice 004-01`, "per the review"). A comment
  explains the technical reason on its own. The link to planning lives in the sprint, the implementation
  report, the commit and the PR, not in the code.
- **The product is bilingual, Brazilian Portuguese and English, from the first screen:** no interface
  text is hardcoded in a component; user-facing text goes through translation keys, and the API returns
  stable error codes that the panel translates.
- **Commits** follow the conventional format, scoped by area: `feat(search): ...`, `fix(mcp): ...`,
  `chore(devcontainer): ...`.

## Locating code: graph before scanning

Before scanning with grep, locate through the graph (`graphify update .` first; it takes seconds and
uses no model):

```bash
graphify def <Name>                 # where it is defined
graphify outline <file>             # symbols in the file, with line numbers
graphify callers <Name>             # who calls it (callees: what it calls)
graphify importers <file>           # who imports it
graphify tests <Name>               # tests that exercise it
graphify affected <Name> --depth 2  # blast radius of a change
```

The graph is a map: confirm by reading the file. Whatever is only resolved at runtime (dynamically
mounted routes, handlers registered by name, enqueued jobs) is confirmed with grep.

## Commands

```bash
# Environment (on the host; .devcontainer/ exists only in the local setup)
cd /root/dev-infra && make up                                   # shared infrastructure
cd /root/make-knowledge/.devcontainer && docker compose up -d
docker compose exec app bash                                    # shell in the container

# Inside the container
bash .devcontainer/post-create.sh                               # provisions everything (idempotent)
graphify update .                                               # refreshes the codebase graph
```

Root commands (they are the contract the agents and the CI rely on):

```bash
pnpm dev                       # starts the API on port 3000 with .env (node --watch)
pnpm ci:check                  # full gate: types:check, lint, format:check and test, stopping at the first failure
pnpm test                      # Vitest projects core, api and arch; vitest.config.ts loads .env.testing
pnpm vitest run <files>        # same environment, only the given files
pnpm types:check               # tsc --noEmit in each package and at the root
pnpm lint && pnpm format:check # ESLint (typescript-eslint, type-aware) and Prettier
pnpm db:generate --name=<x>    # drizzle-kit generate in packages/core; refuses to run without --name
pnpm db:migrate                # applies the migrations to the database of .env with migrate()
pnpm --filter @make-knowledge/api admin:create --email <e-mail>  # creates the first administrator
pnpm --filter @make-knowledge/<package> <script>
```

`admin:create` prints the temporary password once on stdout and exits with 0 (created), 1 (invalid input
or environment) or 2 (refused: an administrator or the e-mail already exists). The browser suite
(`pnpm e2e`, Playwright on `make_knowledge_e2e`) arrives with the panel.
