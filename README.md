# hazy

Turborepo for **hazy**, **hazy-note**, and **hazy-dash** — unified onto **Vite + React + TanStack Router SPAs** on Cloudflare Workers Static Assets, a single **Hono API (`apps/api`)**, one **Better Auth GitHub SSO** session across `*.hz.nknighta.me`, and one **Neon Postgres (`@repo/db`)** database.

**Overview / showcase:** https://apps.nknighta.me/hazy/ (`docs/`, GitHub Pages)

| | |
|---|---|
| `apps/hazy` | Save URLs, search your reading, ask questions about it, read-later digest (`hz.nknighta.me`, dev `:3100`). Vite + React + TanStack Router + `use-intl` (`en` / `ja`). |
| `apps/hazy-note` | Turn saved URLs into your own writing: capture → organise → notes (Quill 2) → analyze → export (`note.hz.nknighta.me`, dev `:3000`). Vite + React + TanStack Router + `@ternlight/base/web` WASM search. |
| `apps/hazy-dash` | Home-screen dashboard — weather, today's reading, recent saves, quick save, Ask (`dash.hz.nknighta.me`, dev `:3200`). Vite + React + TanStack Router. |
| `apps/api` | Unified **Hono Worker** (`api.hz.nknighta.me`, dev `:8787`) serving `/api/auth/*` (Better Auth GitHub SSO), `/v1/**`, and `/v1/note/*`. |
| `packages/api-client` | `@repo/api-client` — typed client (`createHazyClient` / `useHazyClient`), DTO types, and Better Auth React helpers (`useSession`, `signInWithGitHub`, `signOut`). |
| `packages/db` | `@repo/db` — single Drizzle schema + client + migrations + search-vector trigger. |

## Getting started

```bash
pnpm install
# packages/db/.env.local + apps/api/.dev.vars
#   — DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, OPENROUTER_API_KEY
pnpm run dev     # turbo: api :8787, hazy-note :3000, hazy :3100, hazy-dash :3200
```

Local Postgres for development: `apps/hazy-note/scripts/localdb.sh start` (user-owned PG on `127.0.0.1:5433`, no Docker). Then from `packages/db/`: `pnpm db:push && pnpm db:trigger`.

## Tasks (`pnpm run <task>` at the root → `turbo run`)

| Task | |
|---|---|
| `dev` | All dev servers (`--filter=<app>` for one) |
| `build` | `vite build` for all SPAs (`./dist`) |
| `lint` | Biome |
| `check-types` | `tsc --noEmit` across every package |
| `cf:deploy` | `vite build && wrangler deploy` for SPAs; `wrangler deploy` for `apps/api` |
| `db:generate` / `db:migrate` / `db:push` / `db:trigger` / `db:studio` | `@repo/db` |

## Deploy

Four independent Cloudflare Workers on custom domains:

| Worker | Domain | Type |
|---|---|---|
| `hazy-api` (`apps/api`) | `api.hz.nknighta.me` | Hono Worker (`src/index.ts`) |
| `hazy` (`apps/hazy`) | `hz.nknighta.me` | Workers Static Assets (`./dist`) |
| `hazy-note` (`apps/hazy-note`) | `note.hz.nknighta.me` | Workers Static Assets (`./dist`) |
| `hazy-dash` (`apps/hazy-dash`) | `dash.hz.nknighta.me` | Workers Static Assets (`./dist`) |
