# デプロイ・セットアップガイド (`feat/hazy-v2`)

Hazy モノレポは **4つの独立した Cloudflare Workers**（1つの Hono API + 3つの Vite SPA Static Assets）と **Neon Postgres (`@repo/db`)**、および **Better Auth (GitHub SSO)** で構成されています。

---

## 1. アーキテクチャとデプロイ対象

| Worker 名 | ディレクトリ | ドメイン | 種別 | 備考 |
|---|---|---|---|---|
| `hazy-api` | `apps/api` | `api.hz.nknighta.me` | Hono Worker (`src/index.ts`) | DB・AI・Better Auth・全 API (`/v1/**`, `/v1/note/**`, `/api/auth/**`) |
| `hazy` | `apps/hazy` | `hz.nknighta.me` | Workers Static Assets (`./dist`) | メイン SPA（`use-intl` en/ja） |
| `hazy-note` | `apps/hazy-note` | `note.hz.nknighta.me` | Workers Static Assets (`./dist`) | ノート SPA（Quill 2 + `@ternlight/base/web` WASM） |
| `hazy-dash` | `apps/hazy-dash` | `dash.hz.nknighta.me` | Workers Static Assets (`./dist`) | ダッシュボード SPA（GitHub SSO + Connect with Hazy PKCE） |

> フロントエンド 3 アプリは完全な静的 SPA のため、データベース接続情報や API キーなどの**サーバー側シークレットは一切不要**です。

---

## 2. 事前準備（外部サービス）

### 2-1. Neon Postgres (`@repo/db`)
1. Neon でプロジェクト・ブランチを作成し、`DATABASE_URL`（Pooled / Direct 接続文字列）を取得する。
2. ローカルまたは CI からスキーマと全文検索トリガーを反映する（`packages/db/.env.local` に `DATABASE_URL` を設定して実行）：
   ```bash
   pnpm --filter @repo/db db:push
   pnpm --filter @repo/db db:trigger
   ```
   - 既存 DB からの移行時は `users.clerk_id` が nullable で残存するため、既存データと互換性を保ったまま Better Auth 用テーブル（`session`, `account`, `verification`）が追加されます。

### 2-2. GitHub OAuth App
GitHub Settings → Developer settings → OAuth Apps からアプリを作成（本番用とローカル開発用で分けることを推奨）：
- **本番用 Authorization callback URL**:
  `https://api.hz.nknighta.me/api/auth/callback/github`
- **ローカル開発用 Authorization callback URL**:
  `http://localhost:8787/api/auth/callback/github`
- 取得した `Client ID` (`GITHUB_CLIENT_ID`) と `Client Secret` (`GITHUB_CLIENT_SECRET`) を控える。

### 2-3. Better Auth シークレット生成
32 バイト以上のランダム文字列を生成する（例: `openssl rand -base64 32`）。

### 2-4. OpenRouter（任意）
AI 要約・Ask・傾向分析を有効にする場合は OpenRouter の API キー (`OPENROUTER_API_KEY`) を取得する（未設定でもアプリは起動し、フォールバック応答を返します）。

---

## 3. Cloudflare Workers の設定

### 3-1. `apps/api` (`hazy-api`)

`apps/api/wrangler.jsonc` の `vars` には本番用の非機密設定が定義済みです：
- `NEXT_PUBLIC_APP_URL`: `https://hz.nknighta.me`
- `CORS_ALLOWED_ORIGINS`: `https://hz.nknighta.me,https://note.hz.nknighta.me,https://dash.hz.nknighta.me`
- `BETTER_AUTH_URL`: `https://api.hz.nknighta.me`
- `COOKIE_DOMAIN`: `.hz.nknighta.me`（全サブドメイン間の SSO Cookie 共有に必須）
- `OPENROUTER_MODEL_ID`: `google/gemma-4-26b-a4b-it:free`
- `OPENROUTER_SITE_URL`: `https://hz.nknighta.me`
- `OPENROUTER_APP_NAME`: `Hazy`

機密情報（Secrets）は `apps/api/` で `wrangler secret put` を実行して登録します（リポジトリにコミットしないこと）：

```bash
cd apps/api
pnpm exec wrangler secret put DATABASE_URL
pnpm exec wrangler secret put BETTER_AUTH_SECRET
pnpm exec wrangler secret put GITHUB_CLIENT_ID
pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
pnpm exec wrangler secret put OPENROUTER_API_KEY   # 任意
```

### 3-2. フロントエンド SPA 3 アプリ (`apps/hazy`, `apps/hazy-note`, `apps/hazy-dash`)

各アプリの `wrangler.jsonc` は Workers Static Assets 構成です：
```jsonc
{
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```
- **カスタムドメイン**: `apps/hazy-note/wrangler.jsonc` と `apps/hazy-dash/wrangler.jsonc` には `routes` が定義済みです。`apps/hazy` (`hz.nknighta.me`) をカスタムドメインに紐づける場合は Cloudflare ダッシュボードまたは `apps/hazy/wrangler.jsonc` の `routes` で設定してください。
- **環境変数（Vite ビルド時埋め込み / 任意）**:
  - `*.hz.nknighta.me` ドメイン上でアクセスされた場合、`packages/api-client/src/auth.ts` の `resolveDefaultApiBaseUrl()` 等が自動的に本番 URL（`https://api.hz.nknighta.me`, `https://hz.nknighta.me`, `https://note.hz.nknighta.me`）へフォールバックします。
  - 別ドメインへデプロイする場合のみ、`vite build` 前に以下を指定してください：
    - `VITE_API_URL`（全 SPA 共通、`apps/api` の URL）
    - `VITE_APP_URL`, `VITE_HAZY_NOTE_URL`（`apps/hazy` 用）
    - `VITE_HAZY_URL`（`apps/hazy-dash` 用）

---

## 4. デプロイ前チェックとデプロイ手順

### 4-1. 事前検証（モノレポルートで実行）
```bash
pnpm install
pnpm run check-types
pnpm run lint
pnpm --filter api test
pnpm --filter hazy-note test
pnpm --filter hazy-dash test
pnpm run build
```

ドライラン（Cloudflare へのアップロード前確認）：
```bash
pnpm --filter api exec wrangler deploy --dry-run
pnpm --filter hazy exec wrangler deploy --dry-run
pnpm --filter hazy-note exec wrangler deploy --dry-run
pnpm --filter hazy-dash exec wrangler deploy --dry-run
```

### 4-2. 本番デプロイ（Wrangler ログイン済みであること）
```bash
# 1. バックエンド API
pnpm --filter api deploy

# 2. フロントエンド SPA（それぞれ vite build && wrangler deploy を実行）
pnpm --filter hazy cf:deploy
pnpm --filter hazy-note cf:deploy
pnpm --filter hazy-dash cf:deploy
```

---

## 5. ローカル開発セットアップ

1. `apps/api/.dev.vars.example` を `apps/api/.dev.vars` にコピーし、`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=http://localhost:8787`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` を設定（`COOKIE_DOMAIN` はローカルでは空のまま）。
2. ローカル Postgres を使う場合：
   ```bash
   bash apps/hazy-note/scripts/localdb.sh start
   pnpm --filter @repo/db db:push
   pnpm --filter @repo/db db:trigger
   ```
3. 全開発サーバー起動：
   ```bash
   pnpm run dev
   # api:8787 / hazy-note:3000 / hazy:3100 / hazy-dash:3200
   ```
