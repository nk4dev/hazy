# hazy-dash (Vite + React + TanStack Router SPA)

Home-screen dashboard for `dash.hz.nknighta.me` (dev `:3200`), deployed as **Cloudflare Workers Static Assets** (`./dist`, `not_found_handling: "single-page-application"`).

## Key Stack & Auth
- **Vite + React 19 + TanStack Router** (`/` dashboard, `/callback` PKCE callback)
- **Auth**: Supports both **Better Auth GitHub SSO** (`credentials: "include"` across `.hz.nknighta.me`) and **Connect with Hazy** PKCE (`hz_…` Bearer token stored in `localStorage`)
- **Mirror**: `.github/workflows/export-hazy-dash.yml` mirrors `apps/hazy-dash/**` to `nk4dev/hazy-dash`

## Commands
- `pnpm --filter hazy-dash dev` — Vite dev server on `:3200`
- `pnpm --filter hazy-dash build` — Vite production build to `./dist`
- `pnpm --filter hazy-dash test` — Vitest (`src/`)
- `pnpm --filter hazy-dash cf:deploy` — `vite build && wrangler deploy`
