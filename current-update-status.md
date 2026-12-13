# Migration Status (`feat/hazy-v2`)

All GitHub issues `#18`–`#37` for the **Vite + React + TanStack Router SPA + Hono API + Better Auth GitHub SSO** unification are complete:

- **#18–#29**: Gemini export pipeline, API/DB hardening, initial cleanup.
- **#30–#31**: `@repo/db` Better Auth tables (`session`, `account`, `verification`, nullable `clerk_id`) & `apps/api` Better Auth (`1.7.30`) GitHub OAuth + cross-subdomain cookies (`.hz.nknighta.me`) + `bearer()` plugin.
- **#32**: `@repo/api-client` decoupled from `@clerk/nextjs`, added `credentials: "include"`, Better Auth React helpers (`useSession`, `signInWithGitHub`, `signOut`), and `/v1/note/*` client methods.
- **#33**: Consolidated all `apps/hazy-note` DB repo, AI, URL extraction, and Gemini export routes into `apps/api` (`/v1/note/*`).
- **#34**: Migrated `apps/hazy` from Next.js + OpenNext + Clerk to Vite + React + TanStack Router + `use-intl` + Better Auth SPA on Cloudflare Workers Static Assets.
- **#35**: Migrated `apps/hazy-dash` from Next.js + OpenNext to Vite + React + TanStack Router + Workers Static Assets with Better Auth GitHub SSO + Connect with Hazy PKCE.
- **#36**: Migrated `apps/hazy-note` from Next.js + OpenNext + Clerk to Vite + React + TanStack Router + Workers Static Assets (`@ternlight/base/web` WASM + Quill 2 preserved).
- **#37**: Removed Clerk fallback auth, `/v1/webhooks/clerk`, and all `@clerk/*` / `next` / `@opennextjs/cloudflare` dependencies; synced all `CLAUDE.md`, `README.md`, and `docs/ai/flutter/auth.md`.
