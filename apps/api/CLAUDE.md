# apps/api — Hono on Cloudflare Workers

Unified backend (`https://api.hz.nknighta.me`, dev `:8787`) owning all DB access (`@repo/db`), AI/OpenRouter logic, and Better Auth GitHub SSO.

## Auth
- **Better Auth** (`1.7.30`) mounted at `/api/auth/*` with GitHub OAuth (`socialProviders.github`), cross-subdomain cookies (`.hz.nknighta.me`), and `bearer()` plugin.
- **Middleware (`src/middleware/auth.ts`)**: Protects `/v1/**` (except `/v1/connect/token`) via either `hz_…` connected-app tokens (`authVia: "api_token"`) or Better Auth sessions (`authVia: "better_auth"`).
- No Clerk dependencies or webhooks remain.

## Routes
- `/api/auth/*` — Better Auth handler
- `/v1/items`, `/v1/collections`, `/v1/ask`, `/v1/read-later`, `/v1/search`, `/v1/me`, `/v1/profiles`, `/v1/export`, `/v1/connect`
- `/v1/note/*` — `hazy-note` domain endpoints (`/items`, `/projects`, `/notes`, `/tags`, `/analyze`, `/search/chat`, `/export`, `/export/gemini`)

## Runtime & Rules
- Use `ok()` / `fail()` envelopes from `src/lib/api/response.ts`.
- Keep `src/lib/*` `workerd`-compatible (`nodejs_compat` + `global_fetch_strictly_public`).
- Commands: `pnpm --filter api dev`, `check-types`, `lint`, `test`, `deploy`.
