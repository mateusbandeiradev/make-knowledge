@AGENTS.md

<!-- AGENTS.md is the single source of the project instructions, read by any agent tool; this file imports
     it and adds only what is specific to Claude Code. With CLAUDE.md present, Claude Code only reads
     AGENTS.md through the import above. The personal development flow (agents, flow skills, SPEC pipeline)
     lives in CLAUDE.local.md, which is gitignored. -->

## Claude Code

- **Library documentation:** the `context7` MCP server (`resolve-library-id` and `query-docs`) provides the
  current documentation for Hono, Drizzle, pg-boss, React, Vite and the other libraries. Check it before
  using any version-sensitive API; the order is Context7, then the web, then the skill for the area.
- **Stack skills** (`.claude/skills/`): invoke the one for the area before writing or reviewing code in it.

| Skill | When to use |
|---|---|
| `typescript-best-practices` | Types, errors as values, Zod at the boundaries, ESM on Node 24, monorepo modules and async code |
| `hono-best-practices` | Routes, sub-apps, middlewares, validation, error format, `AppType` and the RPC client, API security |
| `drizzle-postgres` | Schema, migrations, queries, transactions, pgvector, full-text search and hybrid search |
| `pg-boss-jobs` | Queues, handlers, retries, idempotency and the ingestion pipeline |
| `mcp-server-typescript` | Per-codebase MCP server: transport, Bearer token, tool design and testing |
| `authentication-authorization` | Login by e-mail and password, two-factor authentication (TOTP), session, per-codebase access and user MCP keys |
| `oauth-authorization` | Future only: social login through Google and GitHub. Not part of the current product |
| `embeddings-rerank` | Embedding and rerank providers behind ports, batching, rate limits, model changes and fakes |
| `code-chunking` | AST-based code chunking and structure-based document chunking, per-chunk hash and incremental reindexing |
| `backend-testing` | Before writing a backend test: what to cover, real Postgres, fakes and architecture tests |
| `react-19-development` | Components, hooks, forms, server state, routes and translations in the panel |
| `vite-development` | `vite.config.ts`, the `/api` proxy, `VITE_` variables, build |
| `vitest` | Frontend tests with Testing Library, in TDD |
| `tailwindcss-development` | Tailwind v4 utility classes in TSX |
| `validar-frontend` | Every task that creates or changes a screen: Vitest, Playwright with axe and per-state screenshots |
| `design-system` | Before any interface work: tokens, colour roles, typography, logo, tables and listings, review checklist |

- **UI:** invoke the `design-system` skill before creating, changing or reviewing any screen. It is the
  single visual reference: a dark-first "retro IDE" look with square corners, Space Grotesk and Space Mono,
  the yellow brand accent used sparingly over a graphite scale, the symbol (two parentheses holding a dot)
  as logo and favicon, and the contract for tables and listings. Its `references/tokens.css` is the source
  for `apps/web/src/index.css`. Note the inverted theme selectors: `:root` carries the dark theme and the
  `.light` class on `<html>` carries the light one.
- **shadcn/ui:** every component and block from https://ui.shadcn.com/ may be used without asking, always
  re-themed to the design-system tokens. A UI library from outside the shadcn ecosystem is a decision to
  report first.
- For new or redesigned screens, the `frontend-design` plugin skill is used within the limits set by
  `design-system`. For an ad hoc screenshot, use `chromium-no-sandbox`.
