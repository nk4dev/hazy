# hazy (Vite + React + TanStack Router SPA)

Pure frontend for `hz.nknighta.me` (dev `:3100`), deployed as **Cloudflare Workers Static Assets** (`./dist`, `not_found_handling: "single-page-application"`). All data access, auth, and AI live in `apps/api` (`api.hz.nknighta.me`).

## Key Stack
- **Vite + React 19 + TanStack Router** (code-based router in `src/routes/router.tsx`)
- **Auth**: Better Auth GitHub SSO via `@repo/api-client/react` (`useSession`, `signInWithGitHub`, `signOut`) with `credentials: "include"` cross-subdomain cookies (`.hz.nknighta.me`)
- **i18n**: `use-intl` (`I18nProvider` in `src/i18n/provider.tsx`) with `messages/{en,ja}.json` and `@/i18n/navigation` compatibility wrappers
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + shadcn/ui

## Commands
- `pnpm --filter hazy dev` — Vite dev server on `:3100`
- `pnpm --filter hazy build` — Vite production build to `./dist`
- `pnpm --filter hazy check-types` / `lint` — TypeScript + Biome
- `pnpm --filter hazy cf:deploy` — `vite build && wrangler deploy`
