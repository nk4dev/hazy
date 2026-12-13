# Hazy Monorepo

Turborepo for the Hazy product suite — unified onto **Vite + React + TanStack Router SPAs** deployed on **Cloudflare Workers Static Assets**, backed by a single **Hono API (`apps/api`)** on Cloudflare Workers (`workerd`), **Neon Postgres (`@repo/db`)**, and **Better Auth GitHub SSO** across `*.hz.nknighta.me`.

## Apps & Packages

- `apps/api` — Unified Hono backend (`https://api.hz.nknighta.me`, dev `:8787`). Owns all `@repo/db` queries, OpenRouter AI logic, Better Auth (`/api/auth/*`), `/v1/**`, and `/v1/note/*`.
- `apps/hazy` — Main Hazy SPA (`https://hz.nknighta.me`, dev `:3100`). Vite + React 19 + TanStack Router + `use-intl` (`en` / `ja`) + Tailwind v4 + shadcn/ui.
- `apps/hazy-note` — Note-taking & synthesis SPA (`https://note.hz.nknighta.me`, dev `:3000`). Vite + React 19 + TanStack Router + Nocturne UI + Quill 2 + `@ternlight/base/web` WASM semantic search.
- `apps/hazy-dash` — Home-screen dashboard SPA (`https://dash.hz.nknighta.me`, dev `:3200`). Vite + React 19 + TanStack Router. Supports both Better Auth GitHub SSO and "Connect with Hazy" PKCE (`hz_…` tokens). Mirrored to `nk4dev/hazy-dash` via `.github/workflows/export-hazy-dash.yml`.
- `packages/api-client` (`@repo/api-client`) — Shared typed API client (`createHazyClient`, `useHazyClient`), wire DTO types, and Better Auth React helpers (`useSession`, `signInWithGitHub`, `signOut`).
- `packages/db` (`@repo/db`) — Single Drizzle schema + Postgres client + migrations + full-text search trigger.

## Package Manager & Commands

- Always use **`pnpm`** (never `npm` or `yarn`). Run `pnpm dedupe` after adding/updating workspace dependencies so `drizzle-orm` / shared peer deps stay deduplicated.
- `pnpm run dev` — Start all dev servers (`api` :8787, `hazy-note` :3000, `hazy` :3100, `hazy-dash` :3200).
- `pnpm run build` — Build all Vite SPAs (`./dist`).
- `pnpm run check-types` — `tsc --noEmit` across all 6 packages.
- `pnpm run lint` — Biome lint across all packages.
- `pnpm --filter <app> cf:deploy` — `vite build && wrangler deploy` (for SPAs) or `wrangler deploy` (for `api`).

## Conventions

- All browser SPAs authenticate via Better Auth cross-subdomain cookies (`credentials: "include"`) on `.hz.nknighta.me`; native/third-party clients use "Connect with Hazy" PKCE (`hz_…` Bearer tokens) or Better Auth `bearer()` tokens.
- Keep `packages/db/src/schema.ts` as the single source of truth; additive schema changes only (`users.clerk_id` is retained nullable for backwards compatibility).
- Keep `CLAUDE.md`, `apps/*/CLAUDE.md`, `README.md`, and `docs/ai/**` in sync with architectural changes.
